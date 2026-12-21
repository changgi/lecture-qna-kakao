#!/usr/bin/env node
/**
 * 단위 검증 — 일상 잡담 필터 · 강의 선택 의도 · 강의/세부 주제 데이터
 * (Node 22+ 의 네이티브 TypeScript 타입 스트리핑으로 lib/*.ts 를 바로 불러온다)
 *
 *   node scripts/unit-smalltalk.mjs
 */
import assert from 'node:assert/strict';

import { compact, detectSmallTalk, isGreeting, matchLectureIntent } from '../lib/smalltalk.ts';
import { directFaqId } from '../lib/intents.ts';
import { FAQ, FAQ_BY_ID, SUBTOPICS, TOPICS, findSubtopic, subtopicsOfTopic } from '../lib/topics.ts';
import {
  DRIVE_FOLDER_URL,
  LECTURE_HOW,
  LECTURE_PORTAL_URL,
  LECTURE_TITLE,
  LECTURE_WHEN,
  OFFLINE_PPTX_URL,
  SCRIPT_PDF_URL,
  matchResourceIntent,
} from '../lib/resources.ts';

let pass = 0;
let fail = 0;

function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    fail += 1;
    console.log(`  \x1b[31m✗\x1b[0m ${name} — ${err.message}`);
  }
}

console.log('\x1b[1m1. 일상 잡담·인사 필터\x1b[0m');
const SMALL_TALK_SAMPLES = [
  '안녕',
  '안녕하세요',
  '안녕하세요!',
  '하이',
  '하잉',
  '반가워요',
  'ㅎㅇ',
  '나 배곺',
  '배고파',
  '배고파요 ㅠㅠ',
  '감사합니다',
  '고마워요',
  '네',
  '넵',
  'ㅋㅋ',
  'ㅋㅋㅋㅋㅋ',
  'ㅎㅎ',
  '화이팅',
  '파이팅!',
  '오늘도 화이팅',
  '졸려요',
  '심심해',
  '뭐해?',
  '잘가요',
  '안녕히 가세요',
  '굿굿',
  '👍',
];
for (const s of SMALL_TALK_SAMPLES) {
  check(`잡담으로 잡힘: ${JSON.stringify(s)}`, () => {
    const r = detectSmallTalk(s);
    assert.ok(r, 'null 이 아님');
    assert.ok(r.reply.length >= 6, '한두 줄 응답');
  });
}

const NOT_SMALL_TALK = [
  '내부망에서 개인정보 엑셀은 어떻게 분석하나요?',
  '배포가 뭐예요?',
  '감사합니다 근데 이거 어떻게 하나요?',
  '워크플로와 에이전트 차이가 뭔가요',
  'R1~R13 규칙을 바꿀 수 있나요?',
  'MCP',
  '오늘 점심시간 언제예요?',
  'ㅋㅋ 이거 어떻게 하나요',
  '빈칸 추정 정확도가 궁금해요',
];
for (const s of NOT_SMALL_TALK) {
  check(`질문은 잡담으로 삼키지 않음: ${JSON.stringify(s)}`, () => {
    assert.equal(detectSmallTalk(s), null);
  });
}

check('인사 판별: 안녕 · 안녕하세요 · 하이 · ㅎㅇ', () => {
  for (const s of ['안녕', '안녕하세요', '하이', 'ㅎㅇ', '반가워요']) assert.equal(isGreeting(s), true, s);
});
check('작별 인사는 인사(greeting)가 아님: 안녕히 가세요', () => {
  assert.equal(isGreeting('안녕히 가세요'), false);
  const r = detectSmallTalk('안녕히 가세요');
  assert.ok(r && r.kind === 'smalltalk');
});

console.log('\x1b[1m2. 강의 이름 의도 파싱\x1b[0m');
check('compact — 공백·기호 제거', () => {
  assert.equal(compact('12/21 FIU 특강'), '1221fiu특강');
});
check('"12/21 FIU 특강" → fiu', () => assert.equal(matchLectureIntent('12/21 FIU 특강'), 'fiu'));
check('"FIU 특강" → fiu', () => assert.equal(matchLectureIntent('FIU 특강'), 'fiu'));
check('"기록관리·고문서 AI" → archive', () => assert.equal(matchLectureIntent('기록관리·고문서 AI'), 'archive'));
check('"AI 실무·커리어" → etc', () => assert.equal(matchLectureIntent('AI 실무·커리어'), 'etc'));
check('"기타 강연 질문" → ax', () => assert.equal(matchLectureIntent('기타 강연 질문'), 'ax'));
check('질문 형태("FIU 특강은 어떤 내용인가요?")는 강의 선택이 아님', () => {
  assert.equal(matchLectureIntent('FIU 특강은 어떤 내용인가요?'), null);
  assert.equal(matchLectureIntent('기록관리 강의 일정이 언제예요'), null);
});

console.log('\x1b[1m3. 강의 4개 · 세부 주제 데이터\x1b[0m');
check('강의는 4개 · 요청한 이름·이모지 순서', () => {
  assert.deepEqual(
    TOPICS.map((t) => `${t.emoji} ${t.name}`),
    ['🏦 12/21 FIU 생성형 AI 특강', '📜 기록관리·고문서 AI', '💼 AI 실무·커리어', '🛠 기타 강연 질문']
  );
});
check('강의마다 세부 주제 4개', () => {
  for (const t of TOPICS) assert.equal(subtopicsOfTopic(t.id).length, 4, t.id);
  assert.equal(SUBTOPICS.length, 16);
});
check('FIU 세부 주제 라벨', () => {
  assert.deepEqual(
    subtopicsOfTopic('fiu').map((s) => s.label),
    ['망분리·0바이트 마스킹', '금융·AML 실무 프롬프트', '생성형 AI 기초', '실습·질문하기']
  );
});
check('세부 주제 라벨은 14자 이내 (카톡 quickReply 제한)', () => {
  for (const s of SUBTOPICS) assert.ok([...s.label].length <= 14, `${s.id}: ${s.label} (${[...s.label].length})`);
});
check('세부 주제 id 유일 · faqIds 모두 존재', () => {
  const ids = new Set();
  for (const s of SUBTOPICS) {
    assert.ok(!ids.has(s.id), `중복 id ${s.id}`);
    ids.add(s.id);
    for (const f of s.faqIds) assert.ok(FAQ_BY_ID[f], `${s.id} → 없는 FAQ ${f}`);
    assert.ok(findSubtopic(s.id), s.id);
  }
});
check('예상 Q&A 26문항 그대로', () => assert.equal(FAQ.length, 26));

console.log('\x1b[1m3-b. R1~R13 · STR 정의 질문 라우팅\x1b[0m');
const DIRECT_CASES = [
  ['R1-13은 무엇이죠?', 'fiu-7'],
  ['R1~R13이 뭐예요?', 'fiu-7'],
  ['R1~R13 탐지 규칙이 뭔가요', 'fiu-7'],
  ['R13이 뭐야', 'fiu-7'],
  ['R1이 뭐야?', 'fiu-7'],
  ['탐지 규칙이 뭐예요?', 'fiu-7'],
  ['탐지규칙 목록 알려줘', 'fiu-7'],
  ['룰 목록', 'fiu-7'],
  ['규칙이 뭐예요?', 'fiu-7'],
  ['STR이 뭐야', 'fiu-8'],
  ['STR 알려줘', 'fiu-8'],
  ['의심거래보고가 무엇인가요?', 'fiu-8'],
];
for (const [text, expected] of DIRECT_CASES) {
  check(`직접 라우팅 ${JSON.stringify(text)} → ${expected}`, () => assert.equal(directFaqId('fiu', text), expected));
}
const DIRECT_NULL = [
  'R1~R13 규칙을 바꿀 수 있나요?',
  'R1~R13 임계값을 조정하고 싶어요',
  'R1~R13에 없는 새로운 패턴이 발견되면 규칙을 추가할 수 있나요?',
  'MCP가 뭐야',
  '무전송이 뭐야',
  '하네스가 뭐야',
  '빈칸 추정 정확도가 궁금해요',
];
for (const text of DIRECT_NULL) {
  check(`조정 질문·타 주제는 직접 라우팅 안 함: ${JSON.stringify(text)}`, () => assert.equal(directFaqId('fiu', text), null));
}
check('규칙 정의 질문도 고문서 강의에서는 fiu-7로 보내지 않음', () => {
  assert.equal(directFaqId('archive', '규칙이 뭐예요?'), null);
});
check('fiu-7 R1~R13 답변 — 13개·4묶음·17개·묶음별 규칙·마무리 문장', () => {
  const a = FAQ_BY_ID['fiu-7'].a;
  for (const s of ['13개 번호 탐지 규칙', '4묶음', '17개', 'R1b', 'R1c', 'R2', 'R6', 'R12', 'R13', 'CTR', 'CDD', '특금법', '위험기반접근(RBA)', '근거 조문·대응 절차·오탐 사유']) {
    assert.ok(a.includes(s), `누락: ${s}`);
  }
  assert.ok(a.length <= 800, `답변 길이 ${a.length}자 (카톡 한 장 한도)`);
});
check('fiu-8 STR 답변 — 의심거래보고·특금법 제4조·FIU', () => {
  const a = FAQ_BY_ID['fiu-8'].a;
  for (const s of ['의심거래보고', '특정금융정보법 제4조', '금융정보분석원', '누설']) assert.ok(a.includes(s), `누락: ${s}`);
});

console.log('\x1b[1m4. 공지·자료·링크 키워드 블록\x1b[0m');
const RESOURCE_CASES = [
  ['공지', 'notice'],
  ['공지사항', 'notice'],
  ['오늘 공지 보여줘', 'notice'],
  ['자료', 'materials'],
  ['자료실', 'materials'],
  ['강의자료', 'materials'],
  ['강의 자료', 'materials'],
  ['PPTX', 'materials'],
  ['스크립트', 'materials'],
  ['자료실 보여줘', 'materials'],
  ['오늘 자료 어디 있어요', 'materials'],
  ['링크', 'links'],
  ['링크 모음', 'links'],
  ['공지·자료', 'hub'],
  ['자료 포털', 'portal'],
  ['질문 보드', 'board'],
  ['오프라인 PPTX', 'pptx'],
  ['자료 스크립트', 'script'],
  ['자료 폴더', 'folder'],
];
for (const [text, expected] of RESOURCE_CASES) {
  check(`키워드 ${JSON.stringify(text)} → ${expected}`, () => assert.equal(matchResourceIntent(text), expected));
}
const RESOURCE_NOT_QUESTIONS = [
  '자료를 어떻게 올리나요?',
  'PPTX 파일이 안 열려요',
  'FIU 특강은 어떤 내용인가요?',
  '링크가 깨졌는데 어떻게 하나요?',
  '강의 일정이 언제예요',
  '공지사항에 뭐라고 쓰여 있나요?',
];
for (const text of RESOURCE_NOT_QUESTIONS) {
  check(`질문 문장은 키워드로 가로채지 않음: ${JSON.stringify(text)}`, () => {
    assert.equal(matchResourceIntent(text), null);
  });
}
check('공지 내용 — 공식 제목·일시·방식', () => {
  assert.equal(LECTURE_TITLE, 'FIU 맞춤형 생성형 인공지능(AI) 활용 역량 강화');
  assert.equal(LECTURE_WHEN, '2026-12-21(월) 14:00~16:00');
  assert.ok(LECTURE_HOW.includes('온나라 PC영상회의'));
});
check('자료 링크 — 확인된 공개 주소', () => {
  assert.equal(LECTURE_PORTAL_URL, 'https://kofiu.archives.ai.kr/');
  assert.ok(OFFLINE_PPTX_URL.startsWith('https://drive.google.com/file/d/1H0u4lmRa0GDEwz_1Ak4_-WR6eJ4-CcXh/'));
  assert.ok(SCRIPT_PDF_URL.startsWith('https://drive.google.com/file/d/1zClJPJgbTIhIXtml-mVg-Tcevel1AKzZ/'));
  assert.equal(DRIVE_FOLDER_URL, 'https://drive.google.com/drive/folders/1nPFqMIQLL6Ppw1_BwlyKlDBVg3P7k1p6');
});
check('내부용 정보(/host·PIN) 없음', () => {
  for (const v of [LECTURE_TITLE, LECTURE_HOW, LECTURE_PORTAL_URL, OFFLINE_PPTX_URL, SCRIPT_PDF_URL, DRIVE_FOLDER_URL]) {
    assert.ok(!/\/host|1212|pin/i.test(v), v);
  }
});

console.log(`\n\x1b[1m결과: ${pass} 통과 · ${fail} 실패\x1b[0m`);
if (fail > 0) process.exitCode = 1;
