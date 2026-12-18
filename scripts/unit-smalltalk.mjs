#!/usr/bin/env node
/**
 * 단위 검증 — 일상 잡담 필터 · 강의 선택 의도 · 강의/세부 주제 데이터
 * (Node 22+ 의 네이티브 TypeScript 타입 스트리핑으로 lib/*.ts 를 바로 불러온다)
 *
 *   node scripts/unit-smalltalk.mjs
 */
import assert from 'node:assert/strict';

import { compact, detectSmallTalk, isGreeting, matchLectureIntent } from '../lib/smalltalk.ts';
import { FAQ, FAQ_BY_ID, SUBTOPICS, TOPICS, findSubtopic, subtopicsOfTopic } from '../lib/topics.ts';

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
check('예상 Q&A 24문항 그대로', () => assert.equal(FAQ.length, 24));

console.log(`\n\x1b[1m결과: ${pass} 통과 · ${fail} 실패\x1b[0m`);
if (fail > 0) process.exitCode = 1;
