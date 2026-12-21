import { createHash } from 'node:crypto';
import { TOPICS, subtopicsOfTopic } from './topics';
import type { FaqEntry, Topic, TopicId } from './types';

/* ── 카카오 스킬 v2.0 응답 빌더 ──────────────────────────────────────── */

export type QuickReply =
  | { action: 'message'; label: string; messageText: string }
  | { action: 'webLink'; label: string; webLinkUrl: string };

export interface SkillResponse {
  version: '2.0';
  template: {
    outputs: Record<string, unknown>[];
    quickReplies?: QuickReply[];
  };
}

export function simpleText(text: string, quickReplies?: QuickReply[]): SkillResponse {
  const out: SkillResponse = {
    version: '2.0',
    template: {
      outputs: [{ simpleText: { text: text.slice(0, 980) } }],
    },
  };
  if (quickReplies?.length) out.template.quickReplies = quickReplies.slice(0, 10);
  return out;
}

export interface ListCardItem {
  title: string;
  description?: string;
  action?: 'message';
  messageText?: string;
}

/** 제목이 잘릴 때 단어 중간에서 끊기지 않도록 */
function clipTitle(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return space > max * 0.6 ? cut.slice(0, space) : cut;
}

export function listCard(
  title: string,
  items: ListCardItem[],
  quickReplies?: QuickReply[],
  buttons?: { label: string; messageText: string }[]
): SkillResponse {
  const card: Record<string, unknown> = {
    header: { title },
    items: items.slice(0, 5).map((it) => ({
      title: clipTitle(it.title, 58),
      description: (it.description ?? '').slice(0, 120),
      action: 'message',
      messageText: it.messageText ?? it.title,
    })),
  };
  if (buttons?.length) {
    card.buttons = buttons.slice(0, 2).map((b) => ({
      action: 'message',
      label: b.label,
      messageText: b.messageText,
    }));
  }
  const out: SkillResponse = {
    version: '2.0',
    template: { outputs: [{ listCard: card }] },
  };
  if (quickReplies?.length) out.template.quickReplies = quickReplies.slice(0, 10);
  return out;
}

/* ── 사용자 식별 ─────────────────────────────────────────────────────── */

/**
 * 카카오 userRequest.user.id 는 저장하지 않는다. 해시 앞자리만 보관해
 * "내 질문 확인"과 익명 닉네임에만 쓴다.
 */
export function hashUser(rawId: string): string {
  const salt = process.env.USER_HASH_SALT || 'lecture-qna-kakao-2026';
  return createHash('sha256').update(`${salt}:${rawId}`).digest('hex').slice(0, 16);
}

const NICK_ADJ = ['차분한', '꼼꼼한', '빠른', '단단한', '따뜻한', '정확한', '느긋한', '예리한'];
const NICK_NOUN = ['기록', '문서', '질문', '분석', '활자', '서고', '연필', '책갈피'];

/** 익명 닉네임 — 같은 사람은 같은 이름으로 보인다 */
export function anonNickname(hash: string): string {
  const a = NICK_ADJ[parseInt(hash.slice(0, 2), 16) % NICK_ADJ.length];
  const n = NICK_NOUN[parseInt(hash.slice(2, 4), 16) % NICK_NOUN.length];
  return `${a} ${n}`;
}

/* ── 강의(주제) 선택 카드 ────────────────────────────────────────────── */

export const TOPIC_PREFIX = '주제 ';
export const LECTURE_PREFIX = '강의 ';
export const SUBTOPIC_PREFIX = '세부 ';

/** 강의 버튼 제목 — "🏦 12/21 FIU 생성형 AI 특강" */
export function lectureLabel(t: Topic): string {
  return `${t.emoji} ${t.name}`;
}

/** 강의 선택 quickReply 라벨 — 카톡 라벨 길이 제한(14자)에 맞춘 짧은 이름 */
const SHORT_LABEL: Record<TopicId, string> = {
  fiu: '🏦 FIU 특강',
  archive: '📜 고문서·기록관리',
  etc: '💼 AI 실무·커리어',
  ax: '🛠 기타 강연 질문',
};

/** 강의 선택 버튼 4개 (quickReplies) */
export function lectureQuickReplies(topics: Topic[] = TOPICS): QuickReply[] {
  return topics.map((t) => ({
    action: 'message' as const,
    label: SHORT_LABEL[t.id] ?? t.short,
    messageText: `${LECTURE_PREFIX}${t.id}`,
  }));
}

/** 강의 선택 카드 — 첫 진입·강의 미선택 상태에서 바로 보여 준다 */
export function topicCard(topics: Topic[], _baseUrl?: string): SkillResponse {
  return listCard(
    '질문할 강의를 먼저 골라 주세요',
    topics.map((t) => ({
      title: lectureLabel(t),
      description: `${t.meta} — ${t.desc}`,
      action: 'message',
      messageText: `${LECTURE_PREFIX}${t.id}`,
    }))
  );
}

/** 강의를 고른 직후 뜨는 세부 주제 버튼 */
export function subtopicQuickReplies(topicId: TopicId): QuickReply[] {
  return subtopicsOfTopic(topicId).map((s) => ({
    action: 'message' as const,
    label: s.label,
    messageText: `${SUBTOPIC_PREFIX}${s.id}`,
  }));
}

/* ── 첫 진입 인사 카드 ───────────────────────────────────────────────── */

/** 첫 화면 허브 카드 제목 — 카톡에는 드롭다운이 없어 카드 제목으로 사용법을 알린다 */
export const WELCOME_TITLE = '송창기 강연 실시간 Q&A — 이렇게 쓰세요';

/**
 * 채널 첫 진입(웰컴)·인사·도움말 — 사용법 3줄 + 메뉴 허브 카드(강의 4개) + 7버튼.
 * 카톡 응답은 outputs 최대 3개·quickReplies 최대 10개까지 허용된다.
 *
 * ※ 카카오톡 채팅방에 들어올 때 보이는 "안녕하세요. 무엇을 도와드릴까요?" 는
 *    카카오가 진입 안내용으로 고정 표시하는 문구라 바꿀 수 없다.
 *    웰컴 블록도 사용자당 최초 1회만 불리므로, 언제든 다시 보이게 하려면
 *    아무 말이나 보내면 이 허브 카드가 나오게 해 두고(여기),
 *    챗봇 하단 메뉴는 오픈빌더 「봇 리스트 메뉴」로 띄운다.
 */
export function welcomeCard(topics: Topic[], baseUrl: string): SkillResponse {
  const greeting = [
    '안녕하세요. 송창기 강사의 「강연 실시간 Q&A」입니다.',
    '',
    '① 아래에서 강의를 고르고 질문을 보내면 AI 1차 답변 + 강사 추가 답변',
    "② '자료'라고 보내면 특강 자료(강의 포털·오프라인 PPTX·발표 스크립트)",
    "③ '공지'·'링크'라고 보내면 공지와 링크 모음도 바로",
  ].join('\n');

  const hubCard = listCard(
    WELCOME_TITLE,
    topics.map((t) => ({
      title: lectureLabel(t),
      description: `${t.meta} — ${t.desc}`,
      action: 'message' as const,
      messageText: `${LECTURE_PREFIX}${t.id}`,
    }))
  );
  return {
    version: '2.0',
    template: {
      outputs: [{ simpleText: { text: greeting } }, ...hubCard.template.outputs],
      quickReplies: [
        ...lectureQuickReplies(topics),
        ...resourceQuickReplies(),
        { action: 'webLink', label: '실시간 질문 보드', webLinkUrl: baseUrl },
        { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
      ],
    },
  };
}

/** 지금 강의 선택 버튼만 보여 줄 때 (잡담·질문 전 강의 미선택) */
export function lectureChoiceOnly(text: string, topics: Topic[] = TOPICS): SkillResponse {
  return simpleText(text, lectureQuickReplies(topics));
}

/* ── 공지·자료·링크 버튼 ─────────────────────────────────────────────── */

/** 첫 화면·카드에 붙는 공지·자료실·링크 모음 버튼 (라벨 14자 이내) */
export function resourceQuickReplies(): QuickReply[] {
  return [
    { action: 'message', label: '📢 공지', messageText: '공지' },
    { action: 'message', label: '📎 자료실', messageText: '자료실' },
    { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
  ];
}

/** 다른 카드들에 곁들이는 자료실 버튼 하나 */
export const MATERIALS_QUICK_REPLY: QuickReply = {
  action: 'message',
  label: '📎 자료실',
  messageText: '자료실',
};

/* ── 예상 Q&A 카드 ───────────────────────────────────────────────────── */

export const FAQ_PREFIX = '예상Q&A ';
export const FAQ_PAGE_SIZE = 5;

export function faqCard(
  topic: Topic,
  entries: FaqEntry[],
  page: number,
  baseUrl: string
): SkillResponse {
  const start = (page - 1) * FAQ_PAGE_SIZE;
  const slice = entries.slice(start, start + FAQ_PAGE_SIZE);
  const hasNext = entries.length > start + FAQ_PAGE_SIZE;

  const items: ListCardItem[] = slice.map((f, i) => ({
    title: `${start + i + 1}. ${f.q}`,
    description: f.summary,
    action: 'message',
    messageText: `${FAQ_PREFIX}${f.id}`,
  }));

  const buttons: { label: string; messageText: string }[] = [];
  if (hasNext) {
    const rest = entries.length - start - FAQ_PAGE_SIZE;
    buttons.push({
      label: rest > 1 ? `다음 ${rest}문항 보기` : '마지막 1문항 보기',
      messageText: `예상 Q&A ${topic.id} ${page + 1}`,
    });
  } else {
    buttons.push({ label: '강의 바꾸기', messageText: '강의 선택' });
  }

  const quickReplies: QuickReply[] = [
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    { action: 'message', label: '강의 바꾸기', messageText: '강의 선택' },
  ];

  return listCard(
    `${topic.emoji} ${topic.short} 자주 묻는 질문 ${page > 1 ? `(${page}쪽)` : ''}`.trim(),
    items,
    quickReplies,
    buttons
  );
}

/** 항목을 눌렀을 때 — 답변 본문 + 계속 볼 버튼 */
export function faqAnswerQuickReplies(topicId: TopicId, baseUrl: string): QuickReply[] {
  return [
    { action: 'message', label: '예상 Q&A 더 보기', messageText: `예상 Q&A ${topicId}` },
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    { ...MATERIALS_QUICK_REPLY },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '강의 바꾸기', messageText: '강의 선택' },
  ];
}

/** 질문에 답한 직후 */
export function afterAnswerQuickReplies(baseUrl: string): QuickReply[] {
  return [
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    { action: 'message', label: '예상 Q&A 보기', messageText: '예상 Q&A' },
    { ...MATERIALS_QUICK_REPLY },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '강의 바꾸기', messageText: '강의 선택' },
  ];
}

/** 강의를 고른 직후 — 세부 주제 버튼 + 예상 Q&A 전체 + 강의 바꾸기 */
export function afterTopicQuickReplies(topicId: TopicId, baseUrl: string): QuickReply[] {
  return [
    ...subtopicQuickReplies(topicId),
    { action: 'message', label: '예상 Q&A 전체', messageText: `예상 Q&A ${topicId}` },
    { ...MATERIALS_QUICK_REPLY },
    { action: 'message', label: '강의 바꾸기', messageText: '강의 선택' },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
  ];
}

/** 카톡 글 길이 제한(1000자)에 맞춰 자른다 */
export function clamp(text: string, max = 900): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}
