import { createHash } from 'node:crypto';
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

/* ── 주제 선택 카드 ──────────────────────────────────────────────────── */

export const TOPIC_PREFIX = '주제 ';

export function topicCard(topics: Topic[], baseUrl: string): SkillResponse {
  return listCard(
    '어떤 강연 주제로 질문하시겠어요?',
    topics.map((t) => ({
      title: t.name,
      description: `${t.meta} — ${t.desc}`,
      action: 'message',
      messageText: `${TOPIC_PREFIX}${t.id}`,
    })),
    [
      { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
      { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    ]
  );
}

/* ── 첫 진입 인사 카드 ───────────────────────────────────────────────── */

/**
 * 채널 첫 진입(웰컴)·인사 — 인사말 3줄과 주제 카드를 한 응답에 담고 바로가기 버튼을 붙인다.
 * 카톡 응답은 outputs 최대 3개·quickReplies 최대 10개까지 허용된다.
 */
export function welcomeCard(topics: Topic[], baseUrl: string): SkillResponse {
  const greeting = [
    '안녕하세요. 송창기 강사의 「강연 실시간 Q&A」입니다.',
    '궁금한 점을 이 채팅창에 그대로 보내 주세요. AI가 바로 1차 답변을 드리고, 강사가 확인해 추가 답변을 답니다.',
    '아래에서 강연 주제를 고르시거나, 예상 Q&A · 실시간 질문 보드 · 실습 자료를 바로 여실 수 있습니다.',
  ].join('\n');

  const themed = topicCard(topics, baseUrl);
  return {
    version: '2.0',
    template: {
      outputs: [{ simpleText: { text: greeting } }, ...themed.template.outputs],
      quickReplies: [
        { action: 'message', label: '예상 Q&A 보기', messageText: '예상 Q&A' },
        { action: 'webLink', label: '실시간 질문 보드', webLinkUrl: baseUrl },
        { action: 'message', label: '강연 실습 파일', messageText: '강연 실습 파일' },
        { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
      ],
    },
  };
}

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
    buttons.push({ label: '주제 바꾸기', messageText: '주제 선택' });
  }

  const quickReplies: QuickReply[] = [
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    { action: 'message', label: '주제 바꾸기', messageText: '주제 선택' },
  ];

  return listCard(
    `${topic.short} 자주 묻는 질문 ${page > 1 ? `(${page}쪽)` : ''}`.trim(),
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
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '주제 바꾸기', messageText: '주제 선택' },
  ];
}

/** 질문에 답한 직후 */
export function afterAnswerQuickReplies(baseUrl: string): QuickReply[] {
  return [
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
    { action: 'message', label: '예상 Q&A 보기', messageText: '예상 Q&A' },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '주제 바꾸기', messageText: '주제 선택' },
  ];
}

/** 주제를 고른 직후 */
export function afterTopicQuickReplies(baseUrl: string): QuickReply[] {
  return [
    { action: 'message', label: '예상 Q&A 보기', messageText: '예상 Q&A' },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: baseUrl },
    { action: 'message', label: '주제 바꾸기', messageText: '주제 선택' },
    { action: 'message', label: '내 질문 확인', messageText: '내 질문 확인' },
  ];
}

/** 카톡 글 길이 제한(1000자)에 맞춰 자른다 */
export function clamp(text: string, max = 900): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}
