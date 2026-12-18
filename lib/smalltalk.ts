import type { TopicId } from './types';

/**
 * 일상 잡담·인사 판별과 강의 선택 의도 파싱.
 *
 * 카톡 챗봇은 "안녕", "나 배곺", "ㅋㅋ" 같은 질문 아닌 말도 그대로 스킬로 보낸다.
 * 이런 말은 절대 Q&A 보드에 질문으로 접수하지 않고, 재치 있게 한두 줄 받아친 뒤
 * 강의 선택 버튼만 다시 보여 준다.
 */

export type SmallTalkKind = 'greeting' | 'smalltalk';

export interface SmallTalkResult {
  kind: SmallTalkKind;
  /** 재치 있게 받아치는 한두 줄 (강의 선택 안내 문구는 라우트가 붙인다) */
  reply: string;
}

/** 소문자로 바꾸고 글자·숫자만 남긴다 — 판정용 */
export function compact(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const GREETING_WORDS = new Set([
  '안녕',
  '안녕하세요',
  '안녕하십니까',
  '안녕하세용',
  '안녕하세요요',
  '안뇽',
  '안뇽하세요',
  '안녕용',
  '하이',
  '하이요',
  '하잉',
  '하이하이',
  '헬로',
  '헬로우',
  'hello',
  'hi',
  'hii',
  'hey',
  '반가워',
  '반가워요',
  '반가워용',
  '반가워요',
  '반갑습니다',
  '방가',
  '방가워요',
  '방가워',
  '방갑습니다',
  'ㅎㅇ',
  'ㅎㅇㅎㅇ',
  '좋은아침',
  '좋은아침이에요',
  '좋은아침이야',
  '굿모닝',
  'goodmorning',
]);

const ACK_WORDS = new Set([
  '네',
  '넵',
  '네넵',
  '넹',
  '예',
  '예요',
  '응',
  '응응',
  '어',
  '오',
  '오케이',
  '오키',
  'ㅇㅋ',
  'ㅇ',
  '굿',
  '굿굿',
  '좋아',
  '좋아요',
  '좋아용',
  '좋습니다',
  '알겠어',
  '알겠어요',
  '알겠습니다',
  '알았어요',
  '그래',
  '그래요',
  '그래용',
  '맞아',
  '맞아요',
  '맞습니다',
  '당연',
  '당연하죠',
  '물론',
  '물론이죠',
  'ok',
  'okay',
  'okk',
  'yes',
  'yep',
  'no',
  'nope',
  '아니',
  '아니요',
  '아뇨',
  'ㅇㅇ',
  'ㅠㅠ',
  'ㅜㅜ',
  'ㅠ',
  'ㅜ',
  '흠',
  '음',
  '와',
  '우와',
  '우와아',
  '대박',
  '대박이네요',
  '최고',
  '최고예요',
  '멋져',
  '멋져요',
  '멋있다',
  '짱',
  '짱이야',
  '고고',
  '레츠고',
]);

const SMALL_TALK_RULES: { test: RegExp; reply: string; maxLen: number }[] = [
  {
    test: /배고|배곺|배곱|배꼽|출출|고파|간식|밥먹|점심먹|저녁먹|야식/,
    maxLen: 16,
    reply: '배가 고프시군요 😋 질문은 든든하게 답해 드릴게요!',
  },
  {
    test: /감사|고마워|고맙|땡큐|thank/,
    maxLen: 20,
    reply: '천만에요 😊 더 궁금한 점이 있으면 편하게 물어보세요!',
  },
  {
    test: /^(ㅋㅋ+|ㅎㅎ+|ㅋㅎ|ㅎㅋ|웃겨|웃기|재밌|재미있)/,
    maxLen: 10,
    reply: 'ㅋㅋ 기분 좋아지는 한 줄이네요 😄',
  },
  {
    test: /화이팅|파이팅|힘내|응원|할수있|할수있다|가즈아|달려/,
    maxLen: 14,
    reply: '화이팅입니다! 💪 오늘 강의도 함께 달려 봐요.',
  },
  {
    test: /졸려|피곤|힘들다|지친다|지쳐|바쁘다|바빠|일이많|눈이감겨|커피/,
    maxLen: 16,
    reply: '고생 많으셨어요 ☕ 잠깐 숨 고르고, 궁금한 것 하나만 골라 물어보세요.',
  },
  {
    test: /^(심심|심심해|심심해요|뭐해|뭐해요|뭐함|뭐하고있|뭐하고있어|누구세요|누구야|누구냐|정체가뭐|뭐하는거야|뭐하는애)(요|용|지|죠|야|임)?$/,
    maxLen: 14,
    reply: '저는 송창기 강사의 강연 Q&A 도우미예요 🙋 질문을 기다리고 있었어요.',
  },
  {
    test: /잘가|잘있어|바이|잘자|굿밤|안녕히|또봐|이따봐|다음에봐/,
    maxLen: 14,
    reply: '네, 좋은 하루 보내세요! 👋 질문이 생기면 언제든 다시 찾아 주세요.',
  },
];

/** 인사인가? — "안녕", "안녕하세요", "하이", "반가워요", "ㅎㅇ" 등 */
export function isGreeting(text: string): boolean {
  const c = compact(text);
  if (!c) return false;
  // "안녕히 가세요", "안녕히 계세요" 는 인사가 아니라 작별 인사
  if (/^(안녕히|잘가|잘있)/.test(c)) return false;
  if (GREETING_WORDS.has(c)) return true;
  // "안녕하세요 강사님"처럼 인사 뒤에 호칭만 붙은 짧은 말
  if (c.length <= 8 && /^(안녕하세요|안녕하십니까|안녕하세용|안녕|하이|헬로|반가워|반갑습니다|ㅎㅇ)/.test(c)) return true;
  return false;
}

/**
 * 일상 잡담·인사 판별.
 * 질문이 아닌 인사·잡담·감탄·오타(예: "나 배곺")면 결과를 돌려주고, 아니면 null.
 */
export function detectSmallTalk(text: string): SmallTalkResult | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  const c = compact(raw);
  if (!c) {
    // 이모지만 보낸 경우
    if (/\p{Extended_Pictographic}/u.test(raw)) {
      return { kind: 'smalltalk', reply: '반가워요 😊 이모지도 잘 받았어요!' };
    }
    return null;
  }

  if (isGreeting(raw)) {
    return {
      kind: 'greeting',
      reply: '안녕하세요! 송창기 강사의 「강연 실시간 Q&A」입니다 😊',
    };
  }

  if (ACK_WORDS.has(c)) {
    return { kind: 'smalltalk', reply: '네, 잘 받았어요 😊' };
  }

  // ㅋㅋㅋㅋ / ㅎㅎㅎ 같은 웃음·울음 자모만
  if (/^[ㅋㅎㅠㅜ]+$/.test(c)) {
    return { kind: 'smalltalk', reply: c.includes('ㅠ') || c.includes('ㅜ') ? '아이고, 힘드셨군요 🥺 저도 옆에서 도울게요.' : 'ㅋㅋ 기분 좋아지는 한 줄이네요 😄' };
  }

  // 질문다운 말("?", "어떻게", "뭐예요" …)이 붙은 길이 있는 문장은 잡담으로 삼키지 않는다
  if (QUESTION_HINT_RE.test(raw) && c.length > 8) return null;

  for (const rule of SMALL_TALK_RULES) {
    if (c.length <= rule.maxLen && rule.test.test(c)) {
      return { kind: 'smalltalk', reply: rule.reply };
    }
  }

  return null;
}

/* ── 강의 선택 의도 ─────────────────────────────────────────────────── */

const LECTURE_INTENTS: { id: TopicId; re: RegExp }[] = [
  { id: 'fiu', re: /^(fiu|1221fiu|fiu특강|1221fiu특강|fiu강의|fiu강연|금융정보분석원특강|금융정보분석원ai특강|금융정보분석원)$/ },
  {
    id: 'archive',
    re: /^(기록관리|고문서|고문서ai|기록관리ai|기록관리고문서|기록관리고문서ai|고문서기록관리|고문서특강|기록관리특강|고문서강의|기록관리강의)(ai)?$/,
  },
  { id: 'etc', re: /^(ai실무|ai실무커리어|실무커리어|실습커리어|ai실무특강|커리어특강)$/ },
  { id: 'ax', re: /^(기타강연|기타강연질문|기타질문|기타특강|공공ax|공공ax강의)$/ },
];

const QUESTION_HINT_RE = /([?？]|어때|어떠|뭐야|뭐예요|뭐에요|뭔가요|인가요|일까|할까|있어|있나|알려|설명|추천|방법|차이|가능|되나|해줘|궁금|어떻게|언제|어디|얼마|누가)/;

/**
 * "12/21 FIU 특강", "기록관리·고문서 AI"처럼 강의 이름만 보낸 경우 강의 선택으로 본다.
 * 질문 형태("FIU 특강은 어떤 내용인가요?")는 강의 선택이 아니다.
 */
export function matchLectureIntent(text: string): TopicId | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  if (QUESTION_HINT_RE.test(raw)) return null;
  const c = compact(raw);
  if (c.length === 0 || c.length > 20) return null;
  for (const intent of LECTURE_INTENTS) {
    if (intent.re.test(c)) return intent.id;
  }
  return null;
}
