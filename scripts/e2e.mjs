#!/usr/bin/env node
/**
 * E2E 검증 — 카톡 스킬 API 실호출 → 저장 → 웹 보드 노출 → 강사 답변 → 카톡 「내 질문 확인」
 *
 *   node scripts/e2e.mjs [BASE_URL]
 *   BASE_URL=https://... node scripts/e2e.mjs
 */

const BASE = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const PIN = process.env.HOST_PIN || '1212';
const UID = `e2e-user-${Date.now()}`;
const stamp = new Date().toISOString();

const results = [];
let pass = 0;
let fail = 0;

function check(name, ok, detail = '') {
  results.push({ name, ok, detail, at: new Date().toISOString() });
  if (ok) {
    pass += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail += 1;
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function timed(label, fn) {
  const t0 = Date.now();
  console.log(`\n\x1b[1m${label}\x1b[0m`);
  const out = await fn();
  console.log(`\x1b[90m  (${Date.now() - t0}ms)\x1b[0m`);
  return out;
}

function outputs(json) {
  return json?.template?.outputs ?? [];
}

function allText(json) {
  return JSON.stringify(outputs(json));
}

async function skill(utterance, userId = UID) {
  const res = await fetch(`${BASE}/api/kakao/skill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userRequest: { utterance, user: { id: userId, type: 'botUserKey' } },
      action: { params: {}, detailParams: {}, clientExtra: {} },
    }),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

let HOST_COOKIE = '';

async function main() {
  console.log(`\x1b[1m강연 실시간 Q&A E2E\x1b[0m · ${BASE} · ${stamp}`);
  console.log(`테스트 사용자: ${UID}\n`);

  /* 1. 상태 */
  await timed('1. /api/health', async () => {
    const res = await fetch(`${BASE}/api/health`);
    const json = await res.json();
    check('health 200', res.status === 200);
    check('저장소 백엔드 확인', Boolean(json.storage), json.storage);
    check('예상 Q&A 24문항', json.seededFaq === 24, `${json.seededFaq}문항`);
    check('LLM 설정 상태 표시', typeof json.llm === 'string', json.llm);
  });

  /* 2. 스킬 GET */
  await timed('2. GET /api/kakao/skill', async () => {
    const res = await fetch(`${BASE}/api/kakao/skill`);
    const json = await res.json();
    check('스킬 GET 200', res.status === 200);
    check('v2.0 규격', json.version === '2.0');
    check('quickReplies 포함', Array.isArray(json.template?.quickReplies));
  });

  /* 3. 인사 → 주제 선택 카드 */
  await timed('3. 인사 → 주제 listCard', async () => {
    const { status, json } = await skill('');
    check('응답 200', status === 200);
    const card = outputs(json).find((o) => o.listCard)?.listCard;
    check('listCard 반환', Boolean(card), card?.header?.title ?? '');
    check('주제 4개', card?.items?.length === 4, `${card?.items?.length ?? 0}개`);
    check(
      '주제 버튼이 "주제 fiu" 전송',
      card?.items?.some((it) => it.messageText === '주제 fiu')
    );
  });

  /* 4. 주제 선택 */
  await timed('4. "주제 fiu" → 주제 연결', async () => {
    const { json } = await skill('주제 fiu');
    const text = allText(json);
    check('FIU 주제 연결 안내', text.includes('FIU 생성형 AI 특강'));
    check('후속 quickReplies(예상 Q&A)', text.includes('예상 Q&A'));
  });

  /* 5. 예상 Q&A 목록 */
  await timed('5. "예상 Q&A" → 예상 질문 카드', async () => {
    const { json } = await skill('예상 Q&A');
    const card = outputs(json).find((o) => o.listCard)?.listCard;
    check('listCard 반환', Boolean(card), card?.header?.title ?? '');
    check('5문항 표시', card?.items?.length === 5, `${card?.items?.length ?? 0}개`);
    check(
      '문항이 "예상Q&A fiu-1" 전송',
      card?.items?.some((it) => it.messageText === '예상Q&A fiu-1')
    );
    check('다음 페이지 버튼', (card?.buttons?.length ?? 0) > 0, JSON.stringify(card?.buttons ?? []));
  });

  /* 6. 예상 Q&A 항목 답변 */
  await timed('6. "예상Q&A fiu-1" → 답변 + 강사 한마디', async () => {
    const { json } = await skill('예상Q&A fiu-1');
    const text = allText(json);
    check('질문 원문 포함', text.includes('내부망·온나라'));
    check('강사 한마디 포함', text.includes('강사 한마디'));
    const qr = (json.template?.quickReplies ?? []).map((r) => r.label).join('|');
    check('다음 문항 버튼', qr.includes('예상 Q&A 더 보기'), qr);
    check('답변 길이 충분', text.length > 300, `${text.length}자`);
  });

  /* 7. 실제 질문 → AI 1차 답변 */
  const questionText = `은행별 엑셀을 한 번에 합쳐서 이상거래를 보고 싶은데 방법이 있을까요? (${UID.slice(-4)})`;
  await timed('7. 질문 발화 → AI 1차 답변 + 저장', async () => {
    const { status, json } = await skill(questionText);
    check('응답 200', status === 200);
    const text = allText(json);
    check('AI 1차 답변 표시', text.includes('AI 1차 답변'));
    check('지식베이스 근거 답변', text.includes('병합') || text.includes('기관'));
    check('보드 게시 안내', text.includes('보드'));
  });

  /* 8. 웹 목록에 반영 */
  let questionId = null;
  await timed('8. 웹 보드 목록에 질문 반영', async () => {
    const res = await fetch(`${BASE}/api/questions?limit=200`, { cache: 'no-store' });
    const json = await res.json();
    const found = json.items.find((q) => q.text === questionText);
    questionId = found?.id ?? null;
    check('질문이 DB에 저장됨', Boolean(found), questionId ?? '없음');
    check('AI 답변 저장', Boolean(found?.ai?.text), found?.ai?.source);
    check('익명 닉네임', Boolean(found?.nickname), found?.nickname);
    check('사용자 원문 id 미저장', Boolean(found?.userKey?.startsWith('') && !found.userKey.includes(UID)));
  });

  if (!questionId) {
    console.log('\n\x1b[31m질문 저장 실패로 이후 단계 중단\x1b[0m');
  } else {
    /* 9. 강사 로그인 */
    await timed('9. 강사 PIN 로그인', async () => {
      const res = await fetch(`${BASE}/api/host/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: PIN }),
      });
      HOST_COOKIE = res.headers.get('set-cookie')?.split(';')[0] ?? '';
      check('로그인 200', res.status === 200);
      check('세션 쿠키 발급', HOST_COOKIE.startsWith('lq_host='), HOST_COOKIE ? 'lq_host' : '없음');
    });

    const instructorText =
      '네, 다중 엑셀 병합으로 기관별 파일을 한 사건으로 합칠 수 있습니다. 열 이름이 다르면 컬럼 매퍼로 연결하고, 기관 태그를 바꾸면 다중 은행 규칙이 다시 계산됩니다. 실습 때 6개 기관 52건 표본으로 먼저 해 보세요.';

    /* 10. 강사 추가 답변 */
    await timed('10. 강사 추가 답변 등록', async () => {
      const res = await fetch(`${BASE}/api/questions/${questionId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: HOST_COOKIE },
        body: JSON.stringify({ text: instructorText }),
      });
      const json = await res.json();
      check('답변 API 200', res.status === 200, json.error ?? '');
      check('답변 저장', json.question?.instructor?.text === instructorText);
      check('답변완료 표시', json.question?.answered === true);
    });

    /* 11. 고정 */
    await timed('11. 보드 상단 고정', async () => {
      const res = await fetch(`${BASE}/api/questions/${questionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: HOST_COOKIE },
        body: JSON.stringify({ pinned: true }),
      });
      const json = await res.json();
      check('PATCH 200', res.status === 200);
      check('pinned = true', json.question?.pinned === true);
    });

    /* 12. 인증 없는 답변은 거부 */
    await timed('12. 미인증 답변 차단', async () => {
      const res = await fetch(`${BASE}/api/questions/${questionId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '무단 답변' }),
      });
      check('401 반환', res.status === 401, String(res.status));
    });

    /* 13. 카톡 「내 질문 확인」 */
    await timed('13. 카톡 "내 질문 확인" → 강사 답변 조회', async () => {
      const { json } = await skill('내 질문 확인');
      const text = allText(json);
      check('내 질문 목록 응답', text.includes('내가 남긴 질문'));
      check('질문 원문 포함', text.includes('은행별 엑셀'));
      check('강사 추가 답변 포함', text.includes('다중 엑셀 병합'));
      check('강사 라벨 표시', text.includes('강사:'));
    });

    /* 14. 보드 최종 상태 */
    await timed('14. 보드 최종 상태 재확인', async () => {
      const res = await fetch(`${BASE}/api/questions?limit=200`, { cache: 'no-store' });
      const json = await res.json();
      const found = json.items.find((q) => q.id === questionId);
      check('강사 답변이 목록에 반영', Boolean(found?.instructor?.text));
      check('고정 상태 유지', found?.pinned === true);
      check('통계에 집계', json.stats.total > 0, `전체 ${json.stats.total}건 · 답변 ${json.stats.answered}건`);
    });
  }

  /* 15. 화면·부속 API */
  await timed('15. 화면·부속 API', async () => {
    const [board, host, setup, qr] = await Promise.all([
      fetch(`${BASE}/`),
      fetch(`${BASE}/host`),
      fetch(`${BASE}/setup`),
      fetch(`${BASE}/api/qr?text=${encodeURIComponent(BASE)}`),
    ]);
    const boardHtml = await board.text();
    check('보드 200', board.status === 200);
    check('보드에 카톡 UI 포함', boardHtml.includes('chat-body') && boardHtml.includes('강연 실시간'));
    check('강사 콘솔 200', host.status === 200);
    check('연동 안내 200', setup.status === 200);
    const qrType = qr.headers.get('content-type') ?? '';
    check('QR SVG', qr.status === 200 && qrType.includes('svg'), qrType);
  });

  const report = {
    base: BASE,
    startedAt: stamp,
    finishedAt: new Date().toISOString(),
    pass,
    fail,
    questionId,
    results,
  };
  const fs = await import('node:fs/promises');
  await fs.writeFile(new URL('../e2e-report.json', import.meta.url), JSON.stringify(report, null, 2), 'utf8');

  console.log(`\n\x1b[1m결과: ${pass} 통과 · ${fail} 실패\x1b[0m`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('\x1b[31mE2E 실행 오류\x1b[0m', err);
  process.exitCode = 1;
});
