#!/usr/bin/env node
/**
 * E2E 검증 — 카톡 스킬 API 실호출 → 저장 → 웹 보드 노출 → 강사 답변 → 카톡 「내 질문 확인」
 *
 *   node scripts/e2e.mjs [BASE_URL]
 *   BASE_URL=https://... node scripts/e2e.mjs
 *
 * v2 — 강의별 선택 플로우 · 일상 잡담 필터링 · 조건부 FIU 링크 카드 검증 포함
 */

const BASE = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const PIN = process.env.HOST_PIN || '1212';
const LECTURE_PORTAL_URL = 'https://kofiu.archives.ai.kr/';
const OFFLINE_PPTX_URL = 'https://drive.google.com/file/d/1H0u4lmRa0GDEwz_1Ak4_-WR6eJ4-CcXh/view';
const SCRIPT_PDF_URL = 'https://drive.google.com/file/d/1zClJPJgbTIhIXtml-mVg-Tcevel1AKzZ/view';
const DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1nPFqMIQLL6Ppw1_BwlyKlDBVg3P7k1p6';
const UID = `e2e-user-${Date.now()}`;
const UID2 = `${UID}-b`;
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

function qr(json) {
  return json?.template?.quickReplies ?? [];
}

function qrLabels(json) {
  return qr(json).map((r) => r.label);
}

function qrMessages(json) {
  return qr(json).filter((r) => r.action === 'message').map((r) => r.messageText);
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

async function boardTotal() {
  const res = await fetch(`${BASE}/api/questions?limit=1`, { cache: 'no-store' });
  const json = await res.json();
  return json?.stats?.total ?? -1;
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
    check('예상 Q&A 26문항', json.seededFaq === 26, `${json.seededFaq}문항`);
    check('강의 4개', json.topics === 4, `${json.topics}개`);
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

  /* 3. 첫 진입(빈 발화) → 사용법+메뉴 허브 카드 */
  await timed('3. 빈 발화 → 사용법 허브 카드(강의 선택) + 버튼', async () => {
    const { status, json } = await skill('');
    check('응답 200', status === 200);
    const card = outputs(json).find((o) => o.listCard)?.listCard;
    check('listCard 반환', Boolean(card), card?.header?.title ?? '');
    check('허브 카드 제목', card?.header?.title === '송창기 강연 실시간 Q&A — 이렇게 쓰세요', card?.header?.title ?? '');
    const usage = outputs(json).find((o) => o.simpleText)?.simpleText?.text ?? '';
    check(
      '사용법 3줄(① ② ③)',
      usage.includes('①') && usage.includes('②') && usage.includes('③') && usage.includes("'자료'") && usage.includes("'공지'") && usage.includes("'링크'"),
      usage.slice(0, 60)
    );
    check('강의 4개', card?.items?.length === 4, `${card?.items?.length ?? 0}개`);
    check(
      '강의 버튼 제목 (요청한 4개)',
      ['🏦 12/21 FIU 생성형 AI 특강', '📜 기록관리·고문서 AI', '💼 AI 실무·커리어', '🛠 기타 강연 질문'].every((t) =>
        card?.items?.some((it) => it.title === t)
      ),
      JSON.stringify(card?.items?.map((it) => it.title) ?? [])
    );
    check(
      '카드 항목이 "강의 fiu" 전송',
      card?.items?.some((it) => it.messageText === '강의 fiu')
    );
    const msgs = qrMessages(json);
    check(
      '강의 선택 quickReply 4개',
      ['강의 fiu', '강의 archive', '강의 etc', '강의 ax'].every((m) => msgs.includes(m)),
      JSON.stringify(msgs)
    );
    check(
      '첫 화면에 공지·자료실·링크 모음 버튼',
      ['공지', '자료실', '링크 모음'].every((m) => msgs.includes(m)),
      JSON.stringify(qrLabels(json))
    );
    check('첫 화면 quickReply 10개 이하', qr(json).length <= 10, `${qr(json).length}개`);
    check(
      '허브 버튼 7개(강의 4 + 공지·자료실·링크 모음)',
      ['강의 fiu', '강의 archive', '강의 etc', '강의 ax', '공지', '자료실', '링크 모음'].every((m) => msgs.includes(m)),
      JSON.stringify(qrLabels(json))
    );
  });

  /* 3b. 인사("안녕")·"메뉴"·"도움말" → 같은 허브 카드 */
  await timed('3b. "안녕"·"메뉴"·"도움말" → 허브 카드(강의 선택)', async () => {
    for (const word of ['안녕', '메뉴', '도움말']) {
      const { json } = await skill(word);
      const card = outputs(json).find((o) => o.listCard)?.listCard;
      check(`${JSON.stringify(word)} listCard 반환`, Boolean(card), card?.header?.title ?? '');
      check(`${JSON.stringify(word)} 강의 4개`, card?.items?.length === 4, `${card?.items?.length ?? 0}개`);
      check(`${JSON.stringify(word)} 로봇 문구 없음`, !allText(json).includes('무엇을 원하는지'));
    }
  });

  /* 3c. 일상 잡담·오타 필터 — 절대 보드에 접수되지 않는다 */
  await timed('3c. 잡담·오타("나 배곺"·"배고파"·"ㅋㅋ"·"화이팅"·"감사합니다"·"네") 필터', async () => {
    const before = await boardTotal();
    const samples = ['나 배곺', '배고파', 'ㅋㅋ', '화이팅', '감사합니다', '네', '졸려요', '잘가요'];
    for (const s of samples) {
      const { status, json } = await skill(s);
      const text = allText(json);
      const msgs = qrMessages(json);
      const ok =
        status === 200 &&
        !text.includes('AI 1차 답변') &&
        !text.includes('kofiu') &&
        !text.includes('정확히 일치') &&
        text.includes('질문할 강의를 먼저 골라 주세요') &&
        !outputs(json).some((o) => o.listCard) &&
        msgs.length === 7 &&
        ['강의 fiu', '강의 archive', '강의 etc', '강의 ax', '공지', '자료실', '링크 모음'].every((m) => msgs.includes(m));
      check(`잡담 필터: ${JSON.stringify(s)} → 재치 응답 + 강의·공지·자료실·링크 버튼`, ok, text.slice(0, 40));
    }
    const after = await boardTotal();
    check('잡담은 Q&A 보드에 접수되지 않음', after === before, `before ${before} → after ${after}`);
    for (const g of ['안녕', '하이']) {
      const { json } = await skill(g);
      const hasLectureButtons = ['강의 fiu', '강의 archive', '강의 etc', '강의 ax'].every((m) => qrMessages(json).includes(m));
      check(`인사 ${JSON.stringify(g)} → 강의 선택 버튼 포함·보드 미접수`, hasLectureButtons && (await boardTotal()) === before);
    }
  });

  /* 3d. 강의 이름으로 선택 — "12/21 FIU 특강" */
  await timed('3d. "12/21 FIU 특강" → 강의 선택 + 세부 주제 버튼', async () => {
    const { status, json } = await skill('12/21 FIU 특강');
    const text = allText(json);
    check('응답 200', status === 200);
    check('FIU 강의 연결 안내', text.includes('12/21 FIU 생성형 AI 특강'));
    const labels = qrLabels(json);
    check(
      'FIU 세부 주제 버튼 4개',
      ['망분리·0바이트 마스킹', '금융·AML 실무 프롬프트', '생성형 AI 기초', '실습·질문하기'].every((l) => labels.includes(l)),
      JSON.stringify(labels)
    );
    check(
      '세부 주제 버튼이 "세부 fiu-…" 전송',
      qrMessages(json).includes('세부 fiu-mask') && qrMessages(json).includes('세부 fiu-aml')
    );
  });

  /* 3e. 세부 주제 버튼 → 예상 Q&A 카드 */
  await timed('3e. "세부 fiu-mask" → 망분리·마스킹 예상 Q&A 카드', async () => {
    const { json } = await skill('세부 fiu-mask');
    const card = outputs(json).find((o) => o.listCard)?.listCard;
    check('listCard 반환', Boolean(card), card?.header?.title ?? '');
    check(
      'fiu-1 · fiu-4 문항',
      card?.items?.some((it) => it.messageText === '예상Q&A fiu-1') &&
        card?.items?.some((it) => it.messageText === '예상Q&A fiu-4'),
      JSON.stringify(card?.items?.map((it) => it.messageText) ?? [])
    );
  });

  /* 4. 주제 선택 (기존 명령 호환) */
  await timed('4. "주제 fiu" → 강의 연결(호환)', async () => {
    const { json } = await skill('주제 fiu');
    const text = allText(json);
    check('FIU 강의 연결 안내', text.includes('12/21 FIU 생성형 AI 특강'));
    check('세부 주제 quickReplies', qrLabels(json).includes('망분리·0바이트 마스킹'));
  });

  /* 4b. 공지·자료·링크 키워드 — 보드에 접수하지 않고 카드로 응답 */
  await timed('4b. "공지"·"자료"·"자료실"·"강의자료"·"링크" 키워드 → 공지·자료실·링크 카드', async () => {
    const before = await boardTotal();

    const notice = await skill('공지');
    const nt = allText(notice.json);
    check('공지 200', notice.status === 200);
    check('공지에 공식 제목', nt.includes('FIU 맞춤형 생성형 인공지능(AI) 활용 역량 강화'));
    check('공지에 일시·방식', nt.includes('2026-12-21(월) 14:00~16:00') && nt.includes('온나라 PC영상회의'));
    check('공지에 질문 방법 안내', nt.includes('실시간 Q&A 보드') && nt.includes('채팅'));
    check('공지에 자료실 버튼', qrMessages(notice.json).includes('자료실'));
    check('공지에 내부용 정보 없음', !/\/host|1212/.test(nt));

    const resourceUrls = [LECTURE_PORTAL_URL, OFFLINE_PPTX_URL, SCRIPT_PDF_URL, DRIVE_FOLDER_URL];
    for (const kw of ['자료', '자료실', '강의자료', '자료실 보여줘']) {
      const r = await skill(kw);
      const card = outputs(r.json).find((o) => o.listCard)?.listCard;
      const links = qr(r.json)
        .filter((x) => x.action === 'webLink')
        .map((x) => x.webLinkUrl);
      check(`"${kw}" 200 · 자료실 listCard`, r.status === 200 && Boolean(card?.header?.title?.includes('자료실')), card?.header?.title ?? '');
      check(
        `"${kw}" 카드 항목 4개(포털·PPTX·스크립트·폴더)`,
        card?.items?.length === 4 &&
          ['자료 포털', '자료 PPTX', '자료 스크립트', '자료 폴더'].every((m) => card.items.some((it) => it.messageText === m)),
        JSON.stringify(card?.items?.map((it) => it.title) ?? [])
      );
      check(`"${kw}" webLink 4개`, resourceUrls.every((u) => links.includes(u)), JSON.stringify(links));
    }

    const linksRes = await skill('링크');
    const linkCard = outputs(linksRes.json).find((o) => o.listCard)?.listCard;
    check('"링크" → 링크 모음 카드', Boolean(linkCard?.header?.title?.includes('링크 모음')), linkCard?.header?.title ?? '');
    const linkUrls = qr(linksRes.json)
      .filter((x) => x.action === 'webLink')
      .map((x) => x.webLinkUrl);
    check(
      '링크 모음에 포털·실시간 보드·자료 폴더',
      linkUrls.includes(LECTURE_PORTAL_URL) && linkUrls.includes(BASE) && linkUrls.includes(DRIVE_FOLDER_URL),
      JSON.stringify(linkUrls)
    );
    check('링크 모음에 내부 콘솔 없음', !allText(linksRes.json).includes('/host'));

    const hub = await skill('📎 공지·자료');
    check(
      '"공지·자료" 허브 카드 → 세 카드 버튼',
      outputs(hub.json).some((o) => o.listCard?.header?.title?.includes('공지')) &&
        ['공지', '자료실', '링크 모음'].every((m) => qrMessages(hub.json).includes(m))
    );

    const portal = await skill('자료 포털');
    check(
      '"자료 포털" → 포털 링크 안내',
      allText(portal.json).includes(LECTURE_PORTAL_URL) &&
        qr(portal.json).some((x) => x.action === 'webLink' && x.webLinkUrl === LECTURE_PORTAL_URL)
    );

    const after = await boardTotal();
    check('공지·자료·링크 키워드는 Q&A 보드에 접수되지 않음', after === before, `before ${before} → after ${after}`);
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
    check('다음 문항 버튼', qrLabels(json).join('|').includes('예상 Q&A 더 보기'));
    check('답변 길이 충분', text.length > 300, `${text.length}자`);
  });

  /* 7. 강의 미선택 질문 → 강의 선택 요청(보드 미접수) → 강의 선택 시 바로 답변 */
  const pendingQuestion = `고문서 빈칸 추정은 원문을 훼손하지 않으면서 어떻게 하나요? (${UID.slice(-4)}-b)`;
  await timed('7. 강의 미선택 질문 → 강의 선택 버튼 → 선택하자 바로 답변', async () => {
    const before = await boardTotal();
    const first = await skill(pendingQuestion, UID2);
    const firstText = allText(first.json);
    check('강의 선택 안내', firstText.includes('강의를 먼저 골라 주세요'));
    check(
      '강의·공지·자료실·링크 버튼 7개(menuQuickReplies)',
      qrMessages(first.json).length === 7 &&
        ['강의 fiu', '공지', '자료실', '링크 모음'].every((m) => qrMessages(first.json).includes(m)),
      JSON.stringify(qrLabels(first.json))
    );
    const mid = await boardTotal();
    check('선택 전에는 보드에 접수되지 않음', mid === before, `before ${before} → mid ${mid}`);

    const second = await skill('강의 archive', UID2);
    const secondText = allText(second.json);
    check('강의를 고르자 질문에 바로 답변', secondText.includes('AI 1차 답변') && secondText.includes('고문서 AI'));
    check('고문서 지식베이스 근거', secondText.includes('가설 레이어') || secondText.includes('근거'));
    check('타 강의 질문에는 kofiu 링크 없음', !secondText.includes('kofiu'), secondText.slice(0, 80));
    const after = await boardTotal();
    check('선택 후 보드에 익명으로 접수', after === mid + 1, `mid ${mid} → after ${after}`);
  });

  /* 8. 실제 질문 → AI 1차 답변 + FIU 링크(조건부) */
  const questionText = `은행별 엑셀을 한 번에 합쳐서 이상거래를 보고 싶은데 방법이 있을까요? (${UID.slice(-4)})`;
  await timed('8. 질문 발화 → AI 1차 답변 + 저장 (FIU → kofiu 링크 포함)', async () => {
    const { status, json } = await skill(questionText);
    check('응답 200', status === 200);
    const text = allText(json);
    check('AI 1차 답변 표시', text.includes('AI 1차 답변'));
    check('지식베이스 근거 답변', text.includes('병합') || text.includes('기관'));
    check('보드 게시 안내', text.includes('보드'));
    check('FIU 질문에는 kofiu.archives.ai.kr 링크 포함', text.includes('https://kofiu.archives.ai.kr'));
    check('로봇 문구 없음', !text.includes('정확히 일치'));
  });

  /* 8b. R1~R13 정의 질문 — 임계값·민감도 답변으로 가던 오답 수정 */
  const UID3 = `${UID}-c`;
  await timed('8b. "R1-13은 무엇이죠?" → R1~R13 정의 답변(조정 질문은 기존 답변 유지)', async () => {
    const sel = await skill('강의 fiu', UID3);
    check('8b 사용자 FIU 강의 연결', sel.status === 200 && allText(sel.json).includes('12/21 FIU 생성형 AI 특강'));
    const { status, json } = await skill('R1-13은 무엇이죠?', UID3);
    const text = allText(json);
    const aiBody = text.split('관련 예상 Q&A')[0];
    check('응답 200', status === 200);
    check('AI 1차 답변 표시', text.includes('AI 1차 답변'));
    check('13개 번호 탐지 규칙이라는 첫 문장', text.includes('R1~R13은 kofiu-harness가 의심 거래를 찾는 13개 번호 탐지 규칙입니다'));
    check('4묶음 안내', text.includes('4묶음') && text.includes('현금 구조화') && text.includes('계좌·이체 우회') && text.includes('가상자산·신규·해외') && text.includes('자체감사 CTR·CDD'));
    check('하위 변형까지 17개', text.includes('17개'));
    check('묶음별 규칙(R1b·R1c·R2·R6·R12·R13)', ['R1b', 'R1c', 'R2', 'R6', 'R12', 'R13'].every((s) => text.includes(s)));
    check('마무리 문장', text.includes('경보마다 근거 조문·대응 절차·오탐 사유를 함께 제시합니다.'));
    check('예전 오답(임계값 15종·민감도 프리셋) 아님', !aiBody.includes('임계값 15종') && !aiBody.includes('민감도 표준'));
    check('답변 잘림 없음(940자 이내)', !text.includes('…\\n') && text.length < 930, `${text.length}자`);

    const tuning = await skill('R1~R13 규칙을 바꿀 수 있나요?', UID3);
    const tt = allText(tuning.json);
    check('조정 질문은 기존 fiu-3 답변 유지', tt.includes('임계값 15종') && tt.includes('3기관 프리셋'));

    const str = await skill('STR이 뭐야', UID3);
    const st = allText(str.json);
    check('"STR이 뭐야" → 의심거래보고 정의 답변', st.includes('의심거래보고') && st.includes('특정금융정보법 제4조'));

    for (const [q, expect] of [
      ['무전송이 뭐야', '무전송'],
      ['하네스가 뭐야', '하네스'],
      ['MCP가 뭐야', 'MCP'],
    ]) {
      const r = await skill(q, UID3);
      const rt = allText(r.json);
      check(`자주 나올 질문 ${JSON.stringify(q)} → 엉뚱하지 않은 답변`, rt.includes('AI 1차 답변') && rt.includes(expect), rt.slice(0, 70));
    }
  });

  /* 9. 웹 목록에 반영 */
  let questionId = null;
  await timed('9. 웹 보드 목록에 질문 반영', async () => {
    const res = await fetch(`${BASE}/api/questions?limit=200`, { cache: 'no-store' });
    const json = await res.json();
    const found = json.items.find((q) => q.text === questionText);
    questionId = found?.id ?? null;
    check('질문이 DB에 저장됨', Boolean(found), questionId ?? '없음');
    check('AI 답변 저장', Boolean(found?.ai?.text), found?.ai?.source);
    check('익명 닉네임', Boolean(found?.nickname), found?.nickname);
    check('사용자 원문 id 미저장', Boolean(found?.userKey && !found.userKey.includes(UID)));
  });

  if (!questionId) {
    console.log('\n\x1b[31m질문 저장 실패로 이후 단계 중단\x1b[0m');
  } else {
    /* 10. 강사 로그인 */
    await timed('10. 강사 PIN 로그인', async () => {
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

    /* 11. 강사 추가 답변 */
    await timed('11. 강사 추가 답변 등록', async () => {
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

    /* 12. 고정 */
    await timed('12. 보드 상단 고정', async () => {
      const res = await fetch(`${BASE}/api/questions/${questionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: HOST_COOKIE },
        body: JSON.stringify({ pinned: true }),
      });
      const json = await res.json();
      check('PATCH 200', res.status === 200);
      check('pinned = true', json.question?.pinned === true);
    });

    /* 13. 인증 없는 답변은 거부 */
    await timed('13. 미인증 답변 차단', async () => {
      const res = await fetch(`${BASE}/api/questions/${questionId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '무단 답변' }),
      });
      check('401 반환', res.status === 401, String(res.status));
    });

    /* 14. 카톡 「내 질문 확인」 */
    await timed('14. 카톡 "내 질문 확인" → 강사 답변 조회', async () => {
      const { json } = await skill('내 질문 확인');
      const text = allText(json);
      check('내 질문 목록 응답', text.includes('내가 남긴 질문'));
      check('질문 원문 포함', text.includes('은행별 엑셀'));
      check('강사 추가 답변 포함', text.includes('다중 엑셀 병합'));
      check('강사 라벨 표시', text.includes('강사:'));
    });

    /* 15. 보드 최종 상태 */
    await timed('15. 보드 최종 상태 재확인', async () => {
      const res = await fetch(`${BASE}/api/questions?limit=200`, { cache: 'no-store' });
      const json = await res.json();
      const found = json.items.find((q) => q.id === questionId);
      check('강사 답변이 목록에 반영', Boolean(found?.instructor?.text));
      check('고정 상태 유지', found?.pinned === true);
      check('통계에 집계', json.stats.total > 0, `전체 ${json.stats.total}건 · 답변 ${json.stats.answered}건`);
    });
  }

  /* 16. 화면·부속 API */
  await timed('16. 화면·부속 API', async () => {
    const [board, host, setup, qrRes] = await Promise.all([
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
    const qrType = qrRes.headers.get('content-type') ?? '';
    check('QR SVG', qrRes.status === 200 && qrType.includes('svg'), qrType);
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
