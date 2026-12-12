import { NextResponse } from 'next/server';
import { answerQuestion, faqReply, retrieve } from '@/lib/answer';
import {
  FAQ_PREFIX,
  TOPIC_PREFIX,
  afterAnswerQuickReplies,
  afterTopicQuickReplies,
  anonNickname,
  clamp,
  faqAnswerQuickReplies,
  faqCard,
  hashUser,
  simpleText,
  topicCard,
  welcomeCard,
  type SkillResponse,
} from '@/lib/kakao';
import { getUserTopic, listUserQuestions, nextId, saveQuestion, setUserTopic } from '@/lib/store';
import { FAQ_BY_ID, TOPIC_MAP, TOPICS, faqOfTopic, isTopicId } from '@/lib/topics';
import type { Question, TopicId } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

interface KakaoUserRequest {
  utterance?: string;
  user?: { id?: string; properties?: { nickname?: string } };
  params?: Record<string, unknown>;
  block?: { id?: string; name?: string };
}

interface KakaoBody {
  userRequest?: KakaoUserRequest;
  action?: {
    params?: Record<string, unknown>;
    clientExtra?: Record<string, unknown>;
    detailParams?: Record<string, { value?: unknown }>;
  };
}

function baseUrl(req: Request): string {
  const env = process.env.NEXT_PUBLIC_BASE_URL;
  if (env) return env.replace(/\/$/, '');
  const host = req.headers.get('host') || 'localhost:3000';
  const proto = /^(localhost|127\.0\.0\.1)/.test(host) ? 'http' : 'https';
  return `${proto}://${host}`;
}

function collectParams(body: KakaoBody): Record<string, string> {
  const out: Record<string, string> = {};
  const push = (obj?: Record<string, unknown>) => {
    if (!obj) return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') out[k] = v;
    }
  };
  push(body.action?.clientExtra);
  push(body.action?.params);
  push(body.userRequest?.params);
  if (body.action?.detailParams) {
    for (const [k, v] of Object.entries(body.action.detailParams)) {
      if (typeof v?.value === 'string') out[k] = v.value;
    }
  }
  return out;
}

const GREETING = [
  '안녕하세요. 송창기 강사의 「강연 실시간 Q&A」입니다.',
  '궁금한 점을 그대로 보내 주시면 AI가 1차 답변을 드리고, 강사가 확인해 추가 답변을 답니다.',
  '아래에서 강연 주제를 먼저 골라 주세요.',
].join('\n');

function topicLine(topicId: TopicId): string {
  const t = TOPIC_MAP[topicId];
  return `${t.name} (${t.meta})`;
}

function formatQuestionForKakao(q: Question, index: number): string {
  const lines = [`${index}) ${clamp(q.text, 90)}`, `   AI: ${clamp(q.ai.text.replace(/\n+/g, ' '), 150)}`];
  if (q.instructor) {
    lines.push(`   강사: ${clamp(q.instructor.text.replace(/\n+/g, ' '), 260)}`);
  } else {
    lines.push('   강사: 확인 후 추가 답변을 달아 드리겠습니다.');
  }
  return lines.join('\n');
}

async function handle(
  utteranceRaw: string,
  userId: string,
  params: Record<string, string>,
  base: string
): Promise<SkillResponse> {
  const utterance = (utteranceRaw ?? '').trim();
  const uid = hashUser(userId || 'anonymous');
  const linked = await getUserTopic(uid);

  // ① 블록 파라미터로 주제가 넘어온 경우 (오픈빌더 버튼 설정)
  const paramTopic = params.topic;
  if (isTopicId(paramTopic)) {
    await setUserTopic(uid, paramTopic);
    return simpleText(
      `${topicLine(paramTopic)} 주제로 연결했습니다.\n이제 질문을 그대로 보내 주세요. 「예상 Q&A」를 누르면 자주 묻는 질문과 답을 먼저 볼 수 있습니다.`,
      afterTopicQuickReplies(base)
    );
  }

  // ② 주제 선택 — "주제 fiu"
  const topicSelect = utterance.match(/^주제\s*(fiu|ax|archive|etc)\s*$/i);
  if (topicSelect) {
    const id = topicSelect[1].toLowerCase() as TopicId;
    await setUserTopic(uid, id);
    return simpleText(
      `${topicLine(id)} 주제로 연결했습니다.\n이제 질문을 그대로 보내 주세요. 「예상 Q&A」를 누르면 자주 묻는 질문과 답을 먼저 볼 수 있습니다.`,
      afterTopicQuickReplies(base)
    );
  }

  if (/^(주제\s*선택|주제\s*바꾸기|주제\s*변경|처음으로)$/.test(utterance)) {
    return topicCard(TOPICS, base);
  }

  // ③ 인사·도움말
  if (!utterance || /^(시작|안녕|안녕하세요|하이|hello|hi|help|도움말|\?)$/i.test(utterance)) {
    return welcomeCard(TOPICS, base);
  }

  // ④ 예상 Q&A 항목 선택 — "예상Q&A fiu-1" (목록보다 먼저 판정)
  const faqHit = utterance.match(new RegExp(`^${FAQ_PREFIX.trim()}\\s*([a-z]+-\\d+)$`, 'i'));
  if (faqHit) {
    const hit = faqReply(faqHit[1].toLowerCase());
    if (hit) {
      const t = TOPIC_MAP[hit.faq.topic];
      const text = `${t.short} 예상 Q&A\n\nQ. ${hit.faq.q}\n\n${hit.text}`;
      return simpleText(clamp(text, 940), faqAnswerQuickReplies(hit.faq.topic, base));
    }
  }
  if (FAQ_BY_ID[utterance]) {
    const hit = faqReply(utterance);
    if (hit) {
      const t = TOPIC_MAP[hit.faq.topic];
      return simpleText(
        clamp(`${t.short} 예상 Q&A\n\nQ. ${hit.faq.q}\n\n${hit.text}`, 940),
        faqAnswerQuickReplies(hit.faq.topic, base)
      );
    }
  }

  // ⑤ 예상 Q&A 목록 — "예상 Q&A", "예상 Q&A fiu 2", "자주 묻는 질문"
  if (/^예상\s*Q\s*&\s*A/i.test(utterance) || /자주\s*묻는\s*질문|FAQ/i.test(utterance)) {
    const m = utterance.match(/(fiu|ax|archive|etc)/i);
    const pageMatch = utterance.match(/(\d+)\s*$/);
    const target: TopicId | null = m ? (m[1].toLowerCase() as TopicId) : linked;
    if (!target) {
      return topicCard(TOPICS, base);
    }
    const page = pageMatch ? Math.max(1, Math.min(3, Number(pageMatch[1]))) : 1;
    return faqCard(TOPIC_MAP[target], faqOfTopic(target), page, base);
  }

  // ⑥ 내 질문 확인
  if (/내\s*질문\s*(확인|보기|조회)|내가\s*남긴/.test(utterance)) {
    const mine = await listUserQuestions(uid, 5);
    if (mine.length === 0) {
      return simpleText(
        '아직 남기신 질문이 없습니다.\n궁금한 점을 그대로 보내 주시면 AI가 바로 1차 답변을 드립니다.',
        afterTopicQuickReplies(base)
      );
    }
    const body = mine.map((q, i) => formatQuestionForKakao(q, i + 1)).join('\n\n');
    return simpleText(`내가 남긴 질문 ${mine.length}건\n\n${body}`, afterAnswerQuickReplies(base));
  }

  // ⑦ 그 밖의 문장 = 질문
  const topicId: TopicId = isTopicId(params.topic) ? params.topic : linked ?? 'etc';
  if (utterance.length > 400) {
    return simpleText('질문이 조금 깁니다. 핵심 한두 문장으로 다시 보내 주시면 정확히 답해 드리겠습니다.', afterAnswerQuickReplies(base));
  }

  const ai = await answerQuestion(topicId, utterance);
  const id = await nextId();
  const question: Question = {
    id,
    topicId,
    userKey: uid,
    nickname: anonNickname(uid),
    text: utterance,
    createdAt: new Date().toISOString(),
    kind: 'audience',
    ai,
    pinned: false,
    answered: false,
  };
  await saveQuestion(question);

  const header = ai.source === 'fallback' ? 'AI 1차 답변' : 'AI 1차 답변';
  const footer = linked
    ? '질문은 Q&A 보드에 익명으로 올라갔습니다. 강사가 확인하면 추가 답변이 붙습니다.'
    : '주제를 아직 고르지 않아 「실습 · 커리어」로 접수했습니다. 「주제 바꾸기」로 다른 주제를 고르실 수 있습니다.';

  const related = retrieve(topicId, utterance, 2).filter((r) => r.score >= 0.2);
  const relatedLine =
    ai.source !== 'llm' && related.length
      ? `\n\n관련 예상 Q&A: ${related.map((r) => r.entry.summary).join(' · ')}`
      : '';

  const text = `[${header} · ${TOPIC_MAP[topicId].short}]\n${ai.text}${relatedLine}\n\n${footer}`;
  return simpleText(clamp(text, 940), afterAnswerQuickReplies(base));
}

export async function POST(req: Request) {
  const base = baseUrl(req);
  let body: KakaoBody = {};
  try {
    body = (await req.json()) as KakaoBody;
  } catch {
    body = {};
  }

  const utterance = body.userRequest?.utterance ?? '';
  const userId = body.userRequest?.user?.id ?? 'anonymous';
  const params = collectParams(body);

  try {
    const res = await handle(utterance, userId, params, base);
    return NextResponse.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[kakao/skill] error', err);
    return NextResponse.json(
      simpleText(
        '잠시 문제가 생겼습니다. 조금 뒤에 다시 보내 주시면 바로 답해 드리겠습니다.',
        [
          { action: 'message', label: '예상 Q&A 보기', messageText: '예상 Q&A' },
          { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: base },
        ]
      ),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

/** 오픈빌더 스킬 URL 검증·상태 확인용 */
export async function GET(req: Request) {
  const base = baseUrl(req);
  return NextResponse.json(
    simpleText(
      `강연 실시간 Q&A 스킬이 정상 동작 중입니다.\n주제 ${TOPICS.length}개 · 예상 Q&A ${Object.keys(FAQ_BY_ID).length}문항\n아래에서 주제를 골라 질문해 보세요.`,
      [
        { action: 'message', label: 'FIU 특강', messageText: `${TOPIC_PREFIX}fiu` },
        { action: 'message', label: '공공 AX', messageText: `${TOPIC_PREFIX}ax` },
        { action: 'message', label: '고문서 AI', messageText: `${TOPIC_PREFIX}archive` },
        { action: 'message', label: '실습·커리어', messageText: `${TOPIC_PREFIX}etc` },
        { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: base },
      ]
    ),
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
