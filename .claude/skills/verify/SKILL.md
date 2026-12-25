---
name: verify
description: "lecture-qna-kakao 변경이 실제로 동작하는지 E2E로 확인한다. 빌드 → 실행 → 실제 요청 → 수치 목표 비교. 테스트·타입 검사만으로 통과라고 말하지 않는다."
---

# verify — 실제로 돌려서 확인한다

변경을 끝냈다고 말하기 전에 이 스킬을 쓴다. 절차와 수치는 같은 폴더의 `verify.recipe.json` 에 있다.

## 규칙

1. 레시피의 `build` → `launch` → `checks` 순서대로 **실제로 실행**한다. 단위 테스트 · 타입 검사만으로 대신하지 않는다.
2. 한 번에 돌리려면: `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py run --project .`
3. **건너뜀(skip)은 통과가 아니다.** 서버가 안 떴거나 확인을 못 했으면 FAIL 로 보고한다.
4. `budgets` 의 숫자 목표(예: `ready_ms`)를 넘으면 FAIL 이다. 못 잰 목표는 «못 쟀다» 고 적는다.
5. 실패하면 고치고 `checks` 를 다시 돌린다. 결과는 `verify-report.json` 에 남는다.

## 수치 목표

`budgets` 는 레시피를 고칠 때만 바꾼다. 바꾸면 이유를 한 줄 적는다.
- `ready_ms` 5000 — `next start` 실측 준비 시간이 1~2초대라서, CI·저속 기기 여유를 두 배 이상 얹었다.
- `ci_p90_minutes` 5 — `run` 이 직접 재지 못하는 목표(못 잼, N/A). GitHub Actions 워크플로가 없어 실측 이력이 없다.

## 이 저장소의 레시피 (lecture-qna-kakao · nextjs)

- build: `npm ci` → `npm run build` (Next.js 15 — 타입 검사 포함, 라우트 12개)
- launch: `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY npm run start` → `http://127.0.0.1:3000/api/health` (60초 대기)
- checks 7:
  1. `home-200` — `/` 200
  2. `health-ok` — `/api/health` 에 `"ok":true`
  3. `health-kb-mode` — `"llm":"knowledge-base-only"` (LLM 키를 비운 무키 조건 확인)
  4. `kakao-skill-get` — `GET /api/kakao/skill` 이 스킬 v2.0 응답
  5. `host-delete-401` — 무인증 `DELETE /api/questions` 는 401
  6. `unit-smalltalk` — `node scripts/unit-smalltalk.mjs` 101 통과 · 0 실패
  7. `e2e` — `node scripts/e2e.mjs http://127.0.0.1:3000` 16단계 131 통과 · 0 실패
- `timeout_s` 900 · `skip_policy` `fail`

### 왜 LLM 키를 비우나

`scripts/e2e.mjs` 는 지식베이스 즉답 문장을 정확히 비교한다. 환경에 `OPENAI_API_KEY` 가 있으면 `lib/answer.ts` 가 생성형을 먼저 시도해 문장이 달라진다(2026-12-25 실측: 키 있을 때 127 통과 · 4 실패, 키 비웠을 때 131/131). 레시피는 CI 와 같은 무키 조건을 만들기 위해 `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY` 로 서버와 E2E 를 돌린다.

### Node 가 PATH 에 없을 때

이 작업 환경에는 Node 가 기본 PATH 에 없다. 레시피 명령 앞의 `export PATH="$HOME/.node/$(ls "$HOME/.node" 2>/dev/null | head -1)/bin:$PATH"` 가 `$HOME/.node` 의 Node(v22.23.5)를 찾아 쓴다. Node 가 이미 PATH 에 있는 CI·로컬에서는 아무 일도 하지 않는다.
