# 주간 유지보수 (WEEKLY_MAINTENANCE.md) — lecture-qna-kakao

> 매주 한 번, 사람이 아니라 **에이전트가 돌려도 되는** 점검 목록. 결과는 숫자로 적는다(예: "95 → 88 KB").
> 규칙: 읽고 재는 것만 자동으로 한다. **커밋 · 푸시 · 배포 · 삭제는 사람의 승인 뒤에** 한다.
> 최종 갱신: 2026-12-25 · 기준선은 이 날 `verify run` 실측값이다.

## 체크리스트

- [ ] **죽은 코드(dead code)** — 아무도 부르지 않는 함수 · 파일 · 내보내기 목록과 줄 수 (`app/`·`lib/`·`scripts/` 전수 grep)
- [ ] **안 쓰는 의존성** — `package.json` 9개(`next`·`qrcode`·`react`·`react-dom` / `@types/*` 4 · `typescript`) 중 import 0인 패키지
- [ ] **불안정 테스트(flaky)** — `node scripts/unit-smalltalk.mjs`(101)와 `node scripts/e2e.mjs`(131)를 3번 돌려 결과가 바뀌는 시험 표시 · 기준선 101/101 · 131/131
- [ ] **CI 시간** — 가장 느린 작업 3개의 소요 시간과 지난주 대비 증감 · 기준선: `npm ci` + `npm run build` (빌드 12라우트) + `run` 전체 · **GitHub Actions 워크플로 없음 → CI 시간 N/A**
- [ ] **번들 · 저장소 용량** — `next build` 의 First Load JS(공유 103 kB · `/` 118 kB · `/host` 116 kB) · `.next/static` 1.0 MB · `.next` 75 MB · `screenshots` 3.8 MB · 큰 파일 TOP 5
- [ ] **문서 최신화** — README · PRODUCT.md · DESIGN.md · SECURITY.md 의 숫자와 명령이 코드와 맞나 (예상 Q&A 26 · 강의 4 · 세부 주제 16 · 단위 101 · E2E 131)
- [ ] **의존성 · 보안** — `npm audit` 결과(기준선: 2건 — next moderate 1 · postcss high 1, 수정은 next 16.5.3 메이저 업그레이드 필요 → 사람이 정할 것) · `agentic-repo-standard lint` RS-10 비밀·개인정보 0
- [ ] **남겨 둔 표시** — 코드의 TODO · FIXME · 임시 주석 개수 (기준선 `app/`·`lib/`·`scripts/` 0건)
- [ ] **크래시 · 오류 로그** — 지난주 반복된 오류 상위 3개 (Vercel 함수 로그 · `/api/kakao/skill` `console.error('[kakao/skill] error')`)
- [ ] **에이전틱 표준 게이트** — `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py lint --project .` → PASS 100.0 / 100 유지

## 주간 명령 (한 번에)

```bash
export PATH="$HOME/.node/$(ls "$HOME/.node" 2>/dev/null | head -1)/bin:$PATH"
node scripts/unit-smalltalk.mjs                                   # 단위 101
npm run build                                                     # 라우트 12 · 타입 검사
python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py lint --project .
python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py run  --project .   # build→launch→checks 7
```

## 보고 형식

| 항목 | 지난주 | 이번 주 | 조치(했나 / 사람이 정할 것) |
|---|---|---|---|
| lint 점수 | 18.0 (문서 전) | 100.0 | 표준 문서 7종 추가 |
| 단위 / E2E | 101 / 131 | 101 / 131 | 변화 없음 |
| npm audit | 2 (next·postcss) | 2 | next 16.5.3 메이저 업그레이드 — 사람이 정할 것 |
