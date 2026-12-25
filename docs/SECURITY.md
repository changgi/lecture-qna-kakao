# lecture-qna-kakao — 위협 모델 (SECURITY.md)

> 위험을 재는 기준. 기능을 더할 때 **신뢰 경계**를 먼저 본다. 상세 감사는 `agent-guardrail-gate` 스킬을 쓴다.
> 최종 갱신: 2026-12-25

## 자산 (Assets)

- 청중 질문 원문 · AI 1차 답변 · 강사 추가 답변 — Upstash Redis 공유 인스턴스의 `lq:` 접두사 키(`lq:q` 해시 · `lq:idx` 정렬 집합 · `lq:u:<해시>:qs` 사용자별 목록).
- 카카오 사용자 식별자 — 원문은 저장하지 않고 SHA-256 해시 앞 16자리(`userKey`)와 그 해시에서 만든 익명 닉네임만 보관.
- 강사 세션 쿠키 `lq_host` — `HOST_SECRET` 으로 만든 HMAC-SHA256 토큰 앞 40자리, 12시간.
- 환경변수 비밀 — `HOST_PIN` · `HOST_SECRET` · `KV_REST_API_URL`/`KV_REST_API_TOKEN`(또는 `UPSTASH_REDIS_REST_*`) · `OPENAI_API_KEY` · `ANTHROPIC_API_KEY` · `USER_HASH_SALT`.
- 지식베이스 — 강의 4개 · 세부 주제 16개 · 예상 Q&A 26문항(`lib/topics.ts`), 공지·자료 링크(`lib/resources.ts`).

## 행위자 (Actors)

- 카카오톡 청중 — 카카오 i 오픈빌더가 보내는 스킬 요청 `userRequest.user.id` · `utterance`. 익명.
- 웹 방문자 — 보드(`/`) 읽기, 웹 질문(`POST /api/questions`), QR(`/api/qr?text=`).
- 강사(송창기) — `/host` PIN 로그인 뒤 `PATCH /api/questions/[id]` · `POST /api/questions/[id]/answer` · `DELETE /api/questions`.
- 외부 서비스 — Vercel(호스팅·환경변수) · Upstash Redis REST · OpenAI/Anthropic(키가 있을 때만 질문 원문 전송).
- 공격자 — 무차별 PIN 대입, 무인증 쓰기, 스팸·대량 질문, 스킬 본문 조작.
- 잘못 움직이는 AI 에이전트 — 생성형 답변의 프롬프트 인젝션·수치 날조.

## 신뢰 경계 (Trust boundaries)

1. **카카오 오픈빌더 → `POST /api/kakao/skill`** — 요청 서명 검증은 하지 않는다(스킬 URL 을 아는 쪽은 누구나 호출 가능 — 한계). 발화 400자 상한, 응답은 JSON 텍스트로만 보내고 HTML 을 조립하지 않는다.
2. **웹 방문자 → `POST /api/questions`** — `text` 2~500자 · `nickname` 16자 · `topicId` 는 4개 허용값만. `x-web-key` 헤더를 SHA-256 해시해 사용자 키로 쓴다.
3. **강사 콘솔 → 강사 API** — `isHostRequest()` 가 `lq_host` 쿠키를 HMAC + `timingSafeEqual` 로 비교하고 실패는 모두 401. 쿠키는 `HttpOnly; SameSite=Lax; Secure(production)`.
4. **앱 → Upstash Redis REST** — `Authorization: Bearer <KV_REST_API_TOKEN>`. 환경변수가 없으면 프로세스 메모리로 폴백한다.
5. **앱 → 생성형 LLM** — 질문 원문과 주제 지식베이스가 함께 전송된다(키가 있을 때만). 3.5초 타임아웃 뒤 지식베이스 폴백.
6. **`GET /api/qr?text=`** — 입력 300자 상한을 `qrcode` SVG 문자열로만 돌려준다(HTML 아님).

## 위협 (Threats · STRIDE)

| STRIDE | 위협 | 대응 |
|---|---|---|
| Spoofing | 강사 PIN 무차별 대입 | `timingSafeEqual` 비교, 실패 401. 시도 횟수 제한(rate limit)은 없다 — 강연 전에 `HOST_PIN`(기본 `1212`)을 바꾼다 |
| Spoofing | 스킬 엔드포인트 위장 호출 | 서명 검증 없음(한계). 공개 보드 읽기 외 강사 권한으로 이어지지 않는다 |
| Tampering | 무인증 답변 등록·고정·비우기 | `PATCH /api/questions/[id]` · `POST …/answer` · `DELETE /api/questions` 모두 `isHostRequest` 401 |
| Repudiation | "그 질문 안 했다" | 설계상 익명(원문 id 미저장) · 질문 `createdAt` · 답변 `at` 시각만 남긴다 |
| Information disclosure | 카카오 user id 노출 | 원문 저장 0 · SHA-256 앞 16자리 해시와 익명 닉네임만 보드에 표시 |
| Information disclosure | 비밀 유출 | 비밀은 Vercel 환경변수에만 · `.env` 는 `.gitignore` · 커밋 전 RS-10 게이트(비밀·개인정보 0) |
| Denial of service | 스팸 질문 · LLM 지연 | 질문 400자 상한 · LLM 3.5초 타임아웃 · 폴링 `since` 버전 최적화. rate limit 은 없다 · Upstash 무료 10,000 명령/일을 공유한다 |
| Elevation of privilege | 쿠키 위조 | HMAC-SHA256(`HOST_SECRET`) + 길이 확인 + `timingSafeEqual` · 12시간 만료 |
| Prompt injection | 생성형 답변이 지식베이스 밖 수치·개인정보를 지어냄 | 시스템 프롬프트에 지식베이스만 사용 · 모르면 모른다 · 개인정보 요구/출력 금지 명시, 실패 시 지식베이스 폴백 |

## 비밀 관리 (Secrets)

- 저장소에 비밀을 두지 않는다. `HOST_PIN` · `HOST_SECRET` · Upstash 토큰 · LLM 키 · `USER_HASH_SALT` 는 Vercel 프로젝트 환경변수로만 등록한다.
- 코드의 기본값(`HOST_PIN` `1212`, `HOST_SECRET` 내장 문자열)은 로컬 시연용이다 — 운영 강연 전에 새 값으로 바꾼다(README 「배포·운영 메모」).
- `.gitignore` 가 `.env` · `.env.local` · `.env*.local` · `*.log` 를 막는다. 커밋 전 `agentic-repo-standard lint` RS-10 으로 키·토큰·주민등록번호·휴대전화 패턴 0을 확인한다.
- 툴킷·에이전트에 비밀을 붙여넣지 않는다. 볼트에 보관하고 화면에서만 쓴다.

## 취약점 신고 (Reporting)

- 공개 이슈에 재현 가능한 악용 절차를 올리지 않는다. 저장소 소유자(GitHub `@changgi`)에게 GitHub 프로필의 공개 연락처로 비공개 제보한다.
- GitHub Security 탭의 비공개 취약점 신고(Private vulnerability reporting)는 2026-12-25 확인 결과 꺼져 있다. 켜는 것은 저장소 관리자 몫이며, 켜면 `https://github.com/changgi/lecture-qna-kakao/security/advisories/new` 로 받는다.
- 접수 후 영업일 3일 내 회신, 영향이 확인되면 7일 안에 수정·배포한다. 강연 당일이면 `/host` 「보드 비우기」와 `HOST_PIN` 교체를 먼저 한다.
