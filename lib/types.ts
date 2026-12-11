export type TopicId = 'fiu' | 'ax' | 'archive' | 'etc';

export interface Topic {
  id: TopicId;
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
