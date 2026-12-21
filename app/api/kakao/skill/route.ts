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
  lectureQuickReplies,
  listCard,
  resourceQuickReplies,
  simpleText,
  topicCard,
  welcomeCard,
  type SkillResponse,
} from '@/lib/kakao';
import { detectSmallTalk, isGreeting, matchLectureIntent } from '@/lib/smalltalk';
import { resourceReply } from '@/lib/notices';
import { isResourceIntent, matchResourceIntent } from '@/lib/resources';
import {
  clearPendingQuestion,
  getPendingQuestion,
  getUserTopic,
  listUserQuestions,
  nextId,
  saveQuestion,
  setPendingQuestion,
  setUserTopic,
} from '@/lib/store';
import { FAQ_BY_ID, TOPIC_MAP, TOPICS, faqOfTopic, findSubtopic, isTopicId } from '@/lib/topics';
import type { Question, SubTopic, TopicId } from '@/lib/types';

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

/** 강의 선택 카드 + 강의 버튼 4개 */
function lecturePicker(base: string): SkillResponse {
  const card = topicCard(TOPICS, base);
  return {
    version: '2.0',
    template: {
      outputs: [
        { simpleText: { text: '질문할 강의를 먼저 골라 주세요.\n고르시면 그 강의에 맞는 세부 주제 버튼을 보여 드릴게요.' } },
        ...card.template.outputs,
      ],
      quickReplies: [
        ...lectureQuickReplies(TOPICS),
        ...resourceQuickReplies(),
        { action: 'webLink', label: '실시간 질문 보드', webLinkUrl: base },
      ],
    },
  };
}

/** 강의 버튼 4개 + 📢 공지·📎 자료실·🔗 링크 모음 3개 (quickReply 7개) */
function menuQuickReplies() {
  return [...lectureQuickReplies(TOPICS), ...resourceQuickReplies()];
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

/**
 * 질문 한 건을 AI 1차 답변 → 저장 → 보드 게시 → 카톡 응답으로 처리한다.
 * FIU 특강 질문일 때만 강의 포털(kofiu.archives.ai.kr) 링크를 붙인다.
 */
async function answerAsQuestion(
  topicId: TopicId,
  utterance: string,
  uid: string,
  base: string,
  fromPending = false,
  persist = true
): Promise<SkillResponse> {
  const topic = TOPIC_MAP[topicId];
  const ai = await answerQuestion(topicId, utterance);
  if (persist) {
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
  }

  const related = retrieve(topicId, utterance, 3)
    .filter((r) => r.score >= 0.2 && r.entry.id !== ai.matchedFaqId)
    .slice(0, 2);
  const relatedLine =
    ai.source !== 'llm' && related.length
      ? `\n\n관련 예상 Q&A: ${related.map((r) => r.entry.summary).join(' · ')}`
      : '';
  // 조건부 링크 카드 — FIU 특강 질문일 때만 강의 포털 주소를 넣는다(카톡이 링크 미리보기 카드를 만든다)
  const portalLine =
    topicId === 'fiu' && !/kofiu/i.test(ai.text) ? '\n\n강의 포털·실습 자료: https://kofiu.archives.ai.kr' : '';
  const intro = fromPending ? '아까 보내 주신 질문에 답해 드려요.\n' : '';
  const text = `${intro}[AI 1차 답변 · ${topic.emoji} ${topic.short}]\n${ai.text}${relatedLine}${portalLine}\n\n질문은 Q&A 보드에 익명으로 올라갔습니다. 강사가 확인하면 추가 답변이 붙습니다.`;
  return simpleText(clamp(text, 940), afterAnswerQuickReplies(base));
}

/** 강의 선택 — 세부 주제 버튼을 띄운다. (전에 보낸 질문이 있으면 바로 답한다) */
async function selectLecture(topicId: TopicId, uid: string, base: string): Promise<SkillResponse> {
  await setUserTopic(uid, topicId);
  const pending = await getPendingQuestion(uid);
  if (pending) {
    await clearPendingQuestion(uid);
    return answerAsQuestion(topicId, pending, uid, base, true);
  }
  const t = TOPIC_MAP[topicId];
  const text = [
    `${t.emoji} ${t.name} — 이 강의로 연결했어요.`,
    '궁금한 점을 그대로 보내 주시면 AI가 1차 답변을 드리고, 강사가 확인해 추가 답변을 답니다.',
    '아래 세부 주제를 누르면 자주 나오는 질문부터 바로 볼 수 있어요.',
  ].join('\n');
  return simpleText(text, afterTopicQuickReplies(topicId, base));
}

/** 세부 주제 버튼 눌렀을 때 — 그 주제의 예상 Q&A를 먼저 보여 준다 */
async function subtopicReply(sub: SubTopic, uid: string, base: string): Promise<SkillResponse> {
  await setUserTopic(uid, sub.topic);
  const t = TOPIC_MAP[sub.topic];
  const qr = afterTopicQuickReplies(sub.topic, base);
  const faqs = sub.faqIds.map((id) => FAQ_BY_ID[id]).filter(Boolean);
  if (faqs.length === 0) {
    return simpleText(
      `좋아요 — 「${sub.label}」 질문을 받고 있어요.\n궁금한 점을 그대로 보내 주시면 AI가 1차 답변을 드리고, 강사가 확인해 추가 답변을 답니다.`,
      qr
    );
  }
  const card = listCard(
    `${t.emoji} ${sub.label}`,
    faqs.map((f) => ({
      title: f.q,
      description: f.summary,
      action: 'message' as const,
      messageText: `${FAQ_PREFIX}${f.id}`,
    })),
    qr
  );
  return {
    version: '2.0',
    template: {
      outputs: [
        { simpleText: { text: `「${sub.label}」에서 자주 나오는 질문이에요.\n궁금한 항목을 누르거나, 질문을 그대로 보내 주세요.` } },
        ...card.template.outputs,
      ],
      quickReplies: qr,
    },
  };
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

  // ① 블록 파라미터로 강의가 넘어온 경우 (오픈빌더 버튼 설정)
  if (isTopicId(params.topic)) {
    return selectLecture(params.topic, uid, base);
  }
  if (params.subtopic) {
    const sub = findSubtopic(params.subtopic);
    if (sub) return subtopicReply(sub, uid, base);
  }

  // ② 강의 선택 명령 — "강의 fiu", "주제 fiu"
  const topicSelect = utterance.match(/^(?:주제|강의|강연)\s*(fiu|ax|archive|etc)\s*$/i);
  if (topicSelect) {
    return selectLecture(topicSelect[1].toLowerCase() as TopicId, uid, base);
  }

  // ②-b 공지·자료·링크 키워드 — 질문으로 접수하지 않고 바로 카드로 안내한다
  //      ("공지"·"자료"·"자료실"·"강의자료"·"링크"·"자료 포털"·"질문 보드" … , 또는 블록 파라미터 resource)
  if (isResourceIntent(params.resource)) {
    return resourceReply(params.resource, base);
  }
  const resource = matchResourceIntent(params.resource) ?? matchResourceIntent(utterance);
  if (resource) {
    return resourceReply(resource, base);
  }
  if (/^(?:(?:주제|강의|강연)\s*(?:선택|바꾸기|변경|목록|고르기)?|처음으로|처음|reset)$/i.test(utterance)) {
    return lecturePicker(base);
  }

  // ③ 세부 주제 버튼 — "세부 fiu-mask"
  const subSelect = utterance.match(/^세부\s*([a-z0-9-]+)\s*$/i);
  if (subSelect) {
    const sub = findSubtopic(subSelect[1].toLowerCase());
    if (sub) return subtopicReply(sub, uid, base);
  }

  // ④ 강의 이름만 보낸 경우 — "12/21 FIU 특강", "기록관리·고문서 AI"
  const intent = matchLectureIntent(utterance);
  if (intent) {
    return selectLecture(intent, uid, base);
  }

  // ⑤ 첫 진입·인사·도움말 → 사용법 3줄 + 메뉴 허브 카드(강의 4개) + 버튼 9개
  if (
    !utterance ||
    /^(시작|도움말|도움|메뉴|사용법|사용방법|이렇게|help|\?)$/i.test(utterance) ||
    isGreeting(utterance)
  ) {
    return welcomeCard(TOPICS, base);
  }

  // ⑥ 일상 잡담·오타·초단문 — 절대 질문으로 접수하지 않는다
  const smallTalk = detectSmallTalk(utterance);
  if (smallTalk) {
    return simpleText(`${smallTalk.reply}\n\n질문할 강의를 먼저 골라 주세요 👇`, menuQuickReplies());
  }

  // ⑦ 예상 Q&A 항목 선택 — "예상Q&A fiu-1" (목록보다 먼저 판정)
  const faqHit = utterance.match(new RegExp(`^${FAQ_PREFIX.trim()}\\s*([a-z]+-\\d+)$`, 'i'));
  if (faqHit) {
    const hit = faqReply(faqHit[1].toLowerCase());
    if (hit) {
      const t = TOPIC_MAP[hit.faq.topic];
      const text = `${t.emoji} ${t.short} 예상 Q&A\n\nQ. ${hit.faq.q}\n\n${hit.text}`;
      return simpleText(clamp(text, 940), faqAnswerQuickReplies(hit.faq.topic, base));
    }
  }
  if (FAQ_BY_ID[utterance]) {
    const hit = faqReply(utterance);
    if (hit) {
      const t = TOPIC_MAP[hit.faq.topic];
      return simpleText(
        clamp(`${t.emoji} ${t.short} 예상 Q&A\n\nQ. ${hit.faq.q}\n\n${hit.text}`, 940),
        faqAnswerQuickReplies(hit.faq.topic, base)
      );
    }
  }

  // ⑧ 예상 Q&A 목록 — "예상 Q&A", "예상 Q&A fiu 2", "자주 묻는 질문"
  if (/^예상\s*Q\s*&\s*A/i.test(utterance) || /자주\s*묻는\s*질문|FAQ/i.test(utterance)) {
    const m = utterance.match(/(fiu|ax|archive|etc)/i);
    const pageMatch = utterance.match(/(\d+)\s*$/);
    const target: TopicId | null = m ? (m[1].toLowerCase() as TopicId) : linked;
    if (!target) {
      return lecturePicker(base);
    }
    const page = pageMatch ? Math.max(1, Math.min(3, Number(pageMatch[1]))) : 1;
    return faqCard(TOPIC_MAP[target], faqOfTopic(target), page, base);
  }

  // ⑨ 내 질문 확인
  if (/내\s*질문\s*(확인|보기|조회)|내가\s*남긴/.test(utterance)) {
    const mine = await listUserQuestions(uid, 5);
    if (mine.length === 0) {
      return simpleText(
        '아직 남기신 질문이 없습니다.\n질문할 강의를 고르신 뒤 궁금한 점을 그대로 보내 주시면 AI가 바로 1차 답변을 드립니다.',
        menuQuickReplies()
      );
    }
    const body = mine.map((q, i) => formatQuestionForKakao(q, i + 1)).join('\n\n');
    return simpleText(`내가 남긴 질문 ${mine.length}건\n\n${body}`, afterAnswerQuickReplies(base));
  }

  // ⑩ 질문 — 강의를 아직 고르지 않았으면 질문을 기억해 두고 강의 선택을 먼저 받는다
  if (utterance.length > 400) {
    return simpleText('질문이 조금 깁니다. 핵심 한두 문장으로 다시 보내 주시면 정확히 답해 드리겠습니다.', afterAnswerQuickReplies(base));
  }
  if (!linked) {
    await setPendingQuestion(uid, utterance);
    return simpleText(
      '좋은 질문이에요! 답변을 드릴 강의를 먼저 골라 주세요.\n아래 버튼을 누르면 방금 보내신 질문에 바로 답해 드릴게요.',
      menuQuickReplies()
    );
  }
  return answerAsQuestion(linked, utterance, uid, base, false, params.dryRun !== '1');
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
      `강연 실시간 Q&A 스킬이 정상 동작 중입니다.\n강의 ${TOPICS.length}개 · 예상 Q&A ${Object.keys(FAQ_BY_ID).length}문항\n「📢 공지」·「📎 자료실」·「🔗 링크 모음」이라고 보내도 바로 안내해 드립니다.\n아래에서 강의를 골라 질문해 보세요.`,
      [
        { action: 'message', label: '🏦 FIU 특강', messageText: `${TOPIC_PREFIX}fiu` },
        { action: 'message', label: '📜 고문서·기록관리', messageText: `${TOPIC_PREFIX}archive` },
        { action: 'message', label: '💼 AI 실무·커리어', messageText: `${TOPIC_PREFIX}etc` },
        { action: 'message', label: '🛠 기타 강연 질문', messageText: `${TOPIC_PREFIX}ax` },
        { action: 'message', label: '📢 공지', messageText: '공지' },
        { action: 'message', label: '📎 자료실', messageText: '자료실' },
        { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
        { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: base },
      ]
    ),
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
