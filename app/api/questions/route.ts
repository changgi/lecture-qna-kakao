import { NextResponse } from 'next/server';
import { answerQuestion } from '@/lib/answer';
import { anonNickname } from '@/lib/kakao';
import { listQuestions, nextId, saveQuestion, stats, getVersion, clearAll } from '@/lib/store';
import { isHostRequest } from '@/lib/auth';
import { isTopicId, TOPICS } from '@/lib/topics';
import type { Question, TopicId } from '@/lib/types';
import { createHash } from 'node:crypto';

export const dynamic = 'force-dynamic';

/** 웹 보드가 3초마다 부르는 목록 API */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const topicParam = url.searchParams.get('topic');
  const limitParam = Number(url.searchParams.get('limit') ?? 300);
  const since = url.searchParams.get('since');

  const topicId: TopicId | undefined = isTopicId(topicParam) ? topicParam : undefined;

  // 폴링 최적화: 버전이 그대로면 본문 없이 알린다(레디스 명령 1회)
  const version = await getVersion();
  if (since && since === version && !topicId) {
    return NextResponse.json(
      { unchanged: true, v: version, serverTime: new Date().toISOString() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const [items, s] = await Promise.all([
    listQuestions({ topicId, limit: Number.isFinite(limitParam) ? Math.min(limitParam, 500) : 300 }),
    stats(),
  ]);

  return NextResponse.json(
    {
      items,
      stats: s,
      topics: TOPICS,
      v: version,
      serverTime: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/** 웹에서 직접 질문 남기기 — 카톡을 쓰지 않는 청중용 */
export async function POST(req: Request) {
  let body: { text?: string; topicId?: string; nickname?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const text = (body.text ?? '').trim();
  if (text.length < 2) {
    return NextResponse.json({ error: '질문이 너무 짧습니다.' }, { status: 400 });
  }
  if (text.length > 500) {
    return NextResponse.json({ error: '질문은 500자 이내로 남겨 주세요.' }, { status: 400 });
  }

  const topicId: TopicId = isTopicId(body.topicId) ? body.topicId : 'etc';

  const cookieKey = req.headers.get('x-web-key') || 'web-anonymous';
  const userKey = `web-${createHash('sha256').update(cookieKey).digest('hex').slice(0, 12)}`;
  const nickname = (body.nickname ?? '').trim().slice(0, 16) || anonNickname(userKey.slice(-8));

  const ai = await answerQuestion(topicId, text);
  const id = await nextId();
  const question: Question = {
    id,
    topicId,
    userKey,
    nickname,
    text,
    createdAt: new Date().toISOString(),
    kind: 'web',
    ai,
    pinned: false,
    answered: false,
  };
  await saveQuestion(question);

  return NextResponse.json({ question }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

/** 보드 전체 비우기(강사 전용) — 강연 시작 전 데모 데이터 정리 */
export async function DELETE(req: Request) {
  if (!isHostRequest(req)) {
    return NextResponse.json({ error: '강사 인증이 필요합니다.' }, { status: 401 });
  }
  await clearAll();
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
