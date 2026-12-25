# 강연 실시간 Q&A — 카카오톡 채널 × 카톡 UI 웹 보드

강연 청중이 **카카오톡 채널**로 질문하면 **AI가 1차 답변**을 즉시 보내고, 웹에서는 **실제 카카오톡
채팅방 UI**로 질문·답변을 실시간으로 보며, **강사(송창기)가 추가 답변**을 달아 다시 카톡 `내 질문
확인`에서 확인할 수 있는 시스템입니다.

- 라이브: **https://lecture-qna-kakao.vercel.app**
- 카톡 스킬: `POST /api/kakao/skill` · `GET /api/kakao/skill`
- 보드: `/` · 강사 콘솔: `/host` · 연동 안내: `/setup`

![보드 데스크톱](screenshots/board-desktop-1440.png)

## 화면

| 파일 | 내용 |
| --- | --- |
| `screenshots/board-desktop-1440.png` | 1440 데스크톱 보드 — 좌측 강연 패널 + 카톡 채팅방 |
| `screenshots/board-mobile-390.png` | 390 모바일 보드 — 전체 화면 채팅 |
| `screenshots/projector-1440.png` | 강연장 프로젝터 모드 (큰 글씨·다크) |
| `screenshots/board-faq-390.png` | 「예상 Q&A」 탭 |
| `screenshots/host-console-1440.png` | 강사 답변 콘솔 (PIN 로그인 후) |
| `screenshots/setup-1440.png` | 카카오 채널 연동 안내 |

## 무엇이 들어 있나

| 구성 | 내용 |
| --- | --- |
| **카톡 스킬 v2.0** | `simpleText` · `listCard` · `quickReplies`. 5초 제한 안에서 즉답(생성형 사용 시 3.5초 타임아웃 후 지식베이스 폴백) |
| **첫 화면 허브 카드** | 첫 진입·인사·`메뉴`·`도움말`·잡담에는 **「송창기 강연 실시간 Q&A — 이렇게 쓰세요」** 카드(사용법 3줄 + 강의 4개 목록) + 버튼 9개(강의 4 · 📢 공지 · 📎 자료실 · 🔗 링크 모음 · 실시간 질문 보드 · 내 질문 확인). 강의를 고르면 강의별 **세부 주제 버튼 4개**(예: 망분리·0바이트 마스킹 · 금융·AML 실무 프롬프트 · 생성형 AI 기초 · 실습·질문하기)가 뜬다. 카톡 채팅방 진입 시 고정 문구 「안녕하세요. 무엇을 도와드릴까요?」는 카카오가 표시하는 진입 안내라 바꿀 수 없고, 웰컴 블록은 사용자당 최초 1회만 불린다 — 그래서 아무 말이나 보내면 허브 카드가 나오고, 채팅방 하단 메뉴는 오픈빌더 **시나리오 설정 → 봇 리스트 메뉴(봇 제너릭 메뉴)** 로 켠다 |
| **📢 공지·📎 자료실·🔗 링크 모음** | 첫 화면 버튼 또는 키워드(`공지`·`자료`·`자료실`·`강의자료`·`링크`·`링크 모음`)로 오늘 FIU 특강 공지, 강의 포털·오프라인 PPTX·발표 스크립트 PDF·드라이브 자료 폴더, 강의 포털·실시간 Q&A 보드·자료 폴더 링크를 카드로 안내한다. 질문으로 접수하지 않는다 |
| **잡담 필터** | `안녕`·`나 배곺`·`ㅋㅋ`·`화이팅`·`감사합니다` 같은 일상 발화·오타·초단문은 **Q&A 보드에 접수하지 않고** 재치 있게 받아친 뒤 강의 버튼만 보여 준다 |
| **주제 4개** | ① FIU 생성형 AI 특강(12/21) ② 기록관리·고문서 AI ③ AI 실무·커리어 ④ 기타 강연 질문 |
| **예상 Q&A 26문항** | 주제별 6~8문항(FIU 8: R1~R13 정의·STR 포함). 질문 + AI 답변 + **강사 한마디** 3단 구성. 웹 「예상 Q&A」 탭과 카톡 「자주 묻는 질문」 카드가 같은 데이터 사용 |
| **AI 1차 답변** | 주제 지식베이스 매칭(즉답, 항상 동작) → `OPENAI_API_KEY`/`ANTHROPIC_API_KEY` 있으면 생성형(3.5초) → 실패 시 지식베이스 폴백. `kofiu.archives.ai.kr` 링크는 **FIU 특강 질문일 때만** 붙는다 |
| **카톡 UI 보드** | 노란 말풍선=청중 질문, 흰 말풍선=AI, 파란 강조=강사 추가 답변, 주제 배지·익명 닉네임·타임스탬프·3초 폴링·필터 탭 |
| **프로젝터 모드** | 강연장 스크린용 큰 글씨·다크 테마 (`Ctrl/Cmd + P`, ESC로 해제) |
| **강사 콘솔** | PIN 인증(httpOnly 서명 쿠키) → 추가 답변 등록·수정, 보드 상단 고정, 답변완료 표시 |
| **부속** | 보드 주소 QR(`/api/qr`), 상태 API(`/api/health`), 웹에서 직접 질문 |

## 구조

```
app/
  page.tsx                  카톡 UI 보드
  host/page.tsx             강사 답변 콘솔
  setup/page.tsx            카카오 채널 연동 안내
  components/ChatBoard.tsx  보드 UI(필터·프로젝터·말풍선)
  components/HostConsole.tsx
  api/kakao/skill/route.ts  카카오 스킬 (GET·POST)
  api/questions/route.ts    목록(GET) · 웹 질문(POST)
  api/questions/[id]/route.ts          고정·답변완료(PATCH)
  api/questions/[id]/answer/route.ts   강사 답변(POST)
  api/host/login/route.ts   PIN 세션
  api/health/route.ts       상태
  api/qr/route.ts           QR SVG
lib/
  topics.ts      강의 4개 · 세부 주제 16개 · 예상 Q&A 26문항 (지식베이스 원본)
  smalltalk.ts   일상 잡담·인사 판별, 강의 이름 의도 파싱
  answer.ts      지식베이스 검색 + 생성형 호출·폴백
  kakao.ts       스킬 응답 빌더 · 익명 닉네임 · 해시
  resources.ts   공지·자료·링크 내용 상수와 키워드 판정
  notices.ts     공지·자료실·링크 모음 카드 빌더
  store.ts       Upstash Redis REST / 메모리 저장소
  auth.ts        PIN 세션(HMAC)
scripts/e2e.mjs  E2E 검증 15단계
```

## 실행

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
node scripts/e2e.mjs http://127.0.0.1:3000
```

## 환경변수

| 이름 | 설명 | 없을 때 |
| --- | --- | --- |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` (또는 `KV_REST_API_URL`/`_TOKEN`) | 질문·답변 영구 저장 (Vercel Storage → Upstash for Redis) | 프로세스 메모리(재시작 시 초기화) |
| `HOST_PIN` | 강사 콘솔 PIN | `1212` |
| `HOST_SECRET` | PIN 세션 서명 키 | 내장 기본값 |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | 생성형 1차 답변 | 지식베이스 즉답만 |
| `LLM_MODEL` | 모델 이름 | `gpt-4o-mini` / `claude-sonnet-4-5` |
| `NEXT_PUBLIC_BASE_URL` | 카톡 버튼의 웹 주소 | 요청 호스트에서 자동 계산 |
| `USER_HASH_SALT` | 카카오 사용자 id 해시 솔트 | 내장 기본값 |

비밀값은 저장소에 넣지 않습니다. Vercel 프로젝트 환경변수로만 등록합니다.

## 카카오 채널 연결

`/setup` 페이지에 오픈빌더 설정 순서, 발화 설계표, `curl` 예시가 있습니다. 요약하면:

1. 오픈빌더 → 스킬 등록(URL `https://<도메인>/api/kakao/skill`)
2. 블록 하나에 스킬 연결, 발화 예시 `예상 Q&A`·`내 질문 확인`·`주제 fiu`
3. 배포 후 채널 연결

스킬이 처리하는 문장:

| 발화 | 동작 |
| --- | --- |
| 인사·빈 값 (`안녕`·`안녕하세요`·`시작`·`메뉴`·`사용법`·`도움말`) | 첫 화면 허브 카드 — 「송창기 강연 실시간 Q&A — 이렇게 쓰세요」 + 사용법 3줄 + 강의 목록 4개 + 버튼 9개 |
| 잡담·오타·초단문 (`나 배곺`·`배고파`·`ㅋㅋ`·`화이팅`·`감사합니다`·`네`) | 보드에 접수하지 않음 — 재치 응답 + 강의 버튼 4개만 |
| `강의 fiu` · `주제 fiu` (ax/archive/etc) 또는 `12/21 FIU 특강` 같은 강의 이름 | 강의 연결 + 세부 주제 버튼 4개 |
| `세부 fiu-mask` (세부 주제 버튼) | 그 세부 주제의 예상 Q&A 카드 |
| `공지` · `공지사항` | 📢 FIU 특강 공지 — 공식 제목·일시(2026-12-21 14:00~16:00)·방식(온나라 PC영상회의)·질문 방법 + 자료실·링크 버튼 |
| `자료` · `자료실` · `강의자료` · `PPTX` · `스크립트` | 📎 자료실 listCard — ① 강의 포털(kofiu.archives.ai.kr) ② 오프라인 PPTX(드라이브) ③ 발표 스크립트 PDF(드라이브) ④ 드라이브 자료 폴더 + webLink 버튼 4개 |
| `링크` · `링크 모음` · `질문 보드` · `자료 포털` | 🔗 링크 모음 — 강의 포털·실시간 Q&A 보드·자료 폴더 |
| `공지·자료` | 📎 공지·자료·링크 허브 카드 — 공지·자료실·링크 모음 버튼 |
| `예상 Q&A` (또는 `자주 묻는 질문`) | 강의별 예상 Q&A 5문항 `listCard` + 다음 페이지 버튼 |
| `예상Q&A fiu-1` | 그 문항의 AI 답변 + 강사 한마디 |
| `내 질문 확인` | 내가 남긴 질문의 AI 답변 + 강사 추가 답변(최근 5건) |
| 그 밖의 문장 (질문) | 강의를 고른 뒤: AI 1차 답변 → 저장 → 보드 게시. 강의 미선택이면 질문을 기억해 두고 강의 선택을 먼저 받음(고르면 바로 답변) |

## 개인정보

- 카카오 `userRequest.user.id` 원문은 저장하지 않고 **SHA-256 해시 앞 16자리**만 보관합니다.
- 보드에는 해시에서 만든 **익명 닉네임**(예: `단단한 연필`)만 표시합니다.
- 질문 원문 외의 개인정보는 수집하지 않고, 강사 콘솔은 PIN 세션 없이는 읽기/쓰기가 모두 401입니다.

## 배포·운영 메모

- Vercel 프로젝트 `lecture-qna-kakao` (팀 `changgi's projects`) · GitHub `changgi/lecture-qna-kakao` `main` 자동 배포.
- 환경변수: `HOST_PIN`(기본 1212 → 강연 전 변경 권장), `HOST_SECRET`(세션 서명). 스토리지는 Vercel Storage 로 연결한
  Upstash for Redis(`upstash-kv-almond-pillow`, Free)를 사용하며 `KV_REST_API_URL`·`KV_REST_API_TOKEN` 이 자동 주입됩니다.
- 이 Redis 는 `korea-archive-mcp` 와 공유합니다. 이 앱은 `lq:` 접두사만 쓰므로 데이터는 섮이지 않지만,
  무료 플랜 명령 한도(10,000/일)를 함께 쓰므로 강연 당일 전에 한 번 확인하는 것이 좋습니다.
  완전히 분리하려면 이 프로젝트 전용 Upstash/Neon 데이터베이스를 만들고 같은 환경변수 이름으로 바꾸면 됩니다.
- 강연 전 정리: `/host` → 「보드 비우기」 (또는 `DELETE /api/questions`, 강사 세션 필요).
- 시연용 표본: `node scripts/seed-demo.mjs https://lecture-qna-kakao.vercel.app`.

## 검증

- `node scripts/unit-smalltalk.mjs` — 잡담 필터·강의 선택 의도·강의/세부 주제 데이터 단위 점검(101항목)
- `node scripts/e2e.mjs <BASE_URL>` — 강의 선택·잡담 필터·세부 주제·질문→AI 답변→저장→강사 답변→`내 질문 확인` 16단계 실호출(131항목). 지식베이스 문장을 정확히 비교하므로 `OPENAI_API_KEY` 가 있는 환경에서는 `env -u OPENAI_API_KEY node scripts/e2e.mjs …` 로 키를 비우고 돌린다.

1. `/api/health` · 2. 스킬 GET · 3. 인사→주제 카드 · 4. 주제 연결 · 5. 예상 Q&A 카드 · 6. 예상 Q&A
답변 · 7. 질문→AI 답변 · 8. DB 저장·익명성 · 9. PIN 로그인 · 10. 강사 답변 · 11. 고정 · 12. 미인증
차단(401) · 13. 카톡 `내 질문 확인`에서 강사 답변 조회 · 14. 보드 최종 상태 · 15. 화면·QR

결과는 `e2e-report.json` 에 남습니다.

### 에이전틱 저장소 표준

- 원칙 문서: `docs/PRODUCT.md` · `DESIGN.md` · `docs/SECURITY.md` · `docs/WEEKLY_MAINTENANCE.md`
- 스스로 검증: `.claude/skills/verify/SKILL.md` + `.claude/skills/verify/verify.recipe.json` (`build` → `launch` → `checks` 7 → `budgets`)
- 감사·실행: `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py lint --project .` · `run --project .`
- 2026-12-25 실측: `lint` 18.0 → **100.0 / 100**, `run` **PASS** · `ready_ms` 1천 ms대 · `ci_p90_minutes` 는 못 잼(GitHub Actions 워크플로 없음)
- GitHub Actions CI: `ci/github-workflows/ci.yml` 에 보존 — GitHub App 에 `workflows` 권한이 없어 `.github/workflows/ci.yml` 로는 푸시가 거부된다(2026-12-25). GitHub 웹 편집기에서 `.github/workflows/ci.yml` 로 복사하면 `ci` 워크플로(단위 101 · `next build` · E2E 131)가 돈다.
