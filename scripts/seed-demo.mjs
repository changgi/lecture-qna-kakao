#!/usr/bin/env node
/**
 * 강연 시연용 표본 질문/답변 넣기 — 강연 전 화면 확인용.
 *   node scripts/seed-demo.mjs https://lecture-qna-kakao.vercel.app
 * 강연 직전에는 /host → 「보드 비우기」로 지우면 된다.
 */

const BASE = (process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const PIN = process.env.HOST_PIN || '1212';

const items = [
  {
    topicId: 'ax',
    text: '보안 심의를 통과하려면 어떤 자료를 미리 준비해야 하나요?',
    answer:
      '데이터 등급표(A/B/C), 외부 전송 0바이트 증빙 화면, 산출물 규격과 검증 절차 세 가지만 있으면 대부분의 심의가 통과됩니다. 특히 브라우저 안에서만 처리된다는 사실을 화면으로 보여 주는 것이 가장 강한 근거가 됩니다.',
  },
  {
    topicId: 'archive',
    text: '빈칸 추정 결과를 보고서에 인용할 때 근거는 어떻게 표기하나요?',
    answer:
      '원문 표기와 추정 표기를 분리해서 적는 것이 원칙입니다. 원문은 □로 그대로 두고, 각주나 별도 표에 추정 한자·근거 채널·신뢰도·미해결 여부를 적습니다. 이렇게 하면 나중에 검증하는 사람이 추정의 근거를 그대로 따라갈 수 있습니다.',
  },
  {
    topicId: 'fiu',
    text: 'R1~R13 규칙에 없는 새로운 패턴이 발견되면 규칙을 추가할 수 있나요?',
    answer:
      '임계값과 조합 규칙은 파라미터로 조정할 수 있고, 완전히 새로운 패턴은 규칙 정의 파일에 추가하면 브라우저 분석기와 CLI가 같은 규칙을 함께 씁니다. 새 규칙을 넣을 때는 반드시 기존 표본으로 오탐이 늘지 않았는지 회귀 확인을 먼저 하시길 권합니다.',
  },
  {
    topicId: 'etc',
    text: '강의가 끝난 뒤에 실습 파일을 혼자 다시 해볼 수 있나요?',
    answer:
      '네, 강의 포털의 실습 화면에 표본과 미션이 그대로 남아 있어 언제든 다시 실행할 수 있습니다. 오프라인 패키지를 받아 두시면 인터넷이 막힌 자리에서도 같은 실습을 반복할 수 있습니다.',
  },
];

async function post(item) {
  const res = await fetch(`${BASE}/api/questions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-web-key': 'demo-seed-2026' },
    body: JSON.stringify({ text: item.text, topicId: item.topicId }),
  });
  const json = await res.json();
  if (!res.ok) {
    console.log(`  ✗ ${item.text} — ${json.error ?? res.status}`);
    return null;
  }
  console.log(`  ✓ [${item.topicId}] ${item.text} → ${json.question.id}`);
  return json.question;
}

async function main() {
  console.log(`표본 질문 넣기 · ${BASE}`);
  const created = [];
  for (const item of items) {
    const q = await post(item);
    if (q) created.push({ id: q.id, answer: item.answer });
  }

  const login = await fetch(`${BASE}/api/host/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: PIN }),
  });
  const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';
  if (!login.ok || !cookie) {
    console.log('  (강사 로그인 실패 — 질문만 넣었습니다)');
    return;
  }

  for (const { id, answer } of created) {
    const res = await fetch(`${BASE}/api/questions/${id}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ text: answer }),
    });
    console.log(`  ${res.ok ? '✓' : '✗'} 강사 답변 ${id}`);
  }
  console.log('완료.');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
