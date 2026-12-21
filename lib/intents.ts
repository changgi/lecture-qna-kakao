import type { TopicId } from './types';

/**
 * 지식베이스 직접 라우팅.
 *
 * 빅그램 유사도만으로는 "R1-13은 무엇이죠?"(정의 질문)가
 * "R1~R13 규칙을 우리 부서 기준에 맞게 바꿀 수 있나요?"(조정 질문, fiu-3)로
 * 잘못 붙던 문제를 막는다. 정의 질문은 정의 FAQ로 정확히 보낸다.
 */

export function compact(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const DEFINITION_RE = /(뭐|무엇|뭔|무슨|설명|소개|정리|목록|구성|알려|뜻|의미|어떤|뭐가|무엇인지)/;
const TUNING_RE = /(바꿀|바꿔|바꾸|변경|조정|수정|튜닝|임계|민감도|프리셋|커스텀|추가|만들|세팅|설정)/;

/** R1·R1b·R1c·R13·R1~R13·R1-13 … 탐지 규칙을 가리키는 표현 */
function mentionsRRules(raw: string, c: string): boolean {
  if (/(?:^|[^a-z0-9])r1(?![0-9])/.test(raw)) return true; // R1, R1b, R1c, R1~R13, R1-13
  if (/r13(?![0-9])/.test(raw)) return true;
  if (/(탐지규칙|이상거래탐지|이상거래규칙|룰목록|규칙목록|탐지룰|13개규칙|17개규칙)/.test(c)) return true;
  return false;
}

/**
 * 발화를 특정 FAQ 로 바로 연결할 수 있으면 그 id 를, 아니면 null 을 돌려준다.
 * 정의 질문(무엇·뭐·설명·목록…)만 잡고, 조정·튜닝 질문은 기존 점수 검색에 맡긴다.
 */
export function directFaqId(topicId: TopicId, text: string): string | null {
  const raw = (text ?? '').toLowerCase();
  const c = compact(text);
  if (!c) return null;

  const isDefinition = DEFINITION_RE.test(raw) || DEFINITION_RE.test(c);
  const isTuning = TUNING_RE.test(raw);
  if (!isDefinition || isTuning) return null;

  if (mentionsRRules(raw, c)) return 'fiu-7';
  if (/(?:^|[^a-z])str(?![a-z])/.test(raw) || c.includes('의심거래보고')) return 'fiu-8';
  // FIU 강의 안에서 "규칙이 뭐예요?", "룰 목록"처럼 흔한 낱말만 온 경우도 R1~R13 정의로 안내
  if (topicId === 'fiu' && /(규칙|룰)/.test(c)) return 'fiu-7';
  return null;
}
