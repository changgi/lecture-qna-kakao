export type TopicId = 'fiu' | 'ax' | 'archive' | 'etc';

export interface Topic {
  id: TopicId;
  /** 강의 선택 버튼 앞에 붙는 이모지 */
  emoji: string;
  /** 아주 짧은 배지용 이름 */
  short: string;
  /** 화면 제목용 이름 */
  name: string;
  /** 강연 일시·성격 */
  meta: string;
  /** 주제 한 줄 소개 */
  desc: string;
  /** 배지 색 */
  tone: 'blue' | 'teal' | 'amber' | 'slate';
}

/** 강의를 고른 뒤 보여 주는 세부 주제 버튼 */
export interface SubTopic {
  /** 전역 고유 id — 카톡 메시지 "세부 <id>" 로도 쓴다 */
  id: string;
  topic: TopicId;
  /** 버튼 라벨 (카톡 quickReply 14자 이내) */
  label: string;
  desc: string;
  /** 버튼을 눌렀을 때 먼저 보여 줄 예상 Q&A id */
  faqIds: string[];
}

export interface FaqEntry {
  /** 전역 고유 id — 카톡 listCard 의 messageText 로도 쓰인다 */
  id: string;
  topic: TopicId;
  /** 청중이 실제로 물을 법한 질문 */
  q: string;
  /** 카톡 listCard 설명 한 줄 */
  summary: string;
  /** AI 1차 답변 (지식베이스 정답) */
  a: string;
  /** 강사 한마디 — 실무 팁 */
  tip: string;
  /** 검색 매칭용 키워드 */
  tags: string[];
}

export type QuestionKind = 'audience' | 'web';

export interface AiAnswer {
  text: string;
  /** 'kb' = 주제 지식베이스 즉답, 'llm' = 생성형 모델 응답 */
  source: 'kb' | 'llm' | 'fallback';
  /** kb 매칭에 쓰인 FAQ id (있으면) */
  matchedFaqId?: string;
  latencyMs: number;
}

export interface InstructorAnswer {
  text: string;
  at: string;
}

export interface Question {
  id: string;
  topicId: TopicId;
  /** 카톡 user id 또는 웹 세션 키 — 원문은 저장하지 않고 해시만 */
  userKey: string;
  nickname: string;
  text: string;
  createdAt: string;
  kind: QuestionKind;
  ai: AiAnswer;
  instructor?: InstructorAnswer;
  pinned: boolean;
  answered: boolean;
}

/** 웹 보드가 그리는 한 줄 — 청중 질문 또는 예상 Q&A */
export type BoardItem =
  | { type: 'question'; at: string; question: Question }
  | { type: 'faq'; at: string; faq: FaqEntry };
