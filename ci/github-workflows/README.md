# GitHub Actions CI — 보존본

`.github/workflows/ci.yml` 로 푸시하면 GitHub App 에 `workflows` 권한이 없어 거부된다(2026-12-25 실측:
`refusing to allow a GitHub App to create or update workflow '.github/workflows/ci.yml' without 'workflows' permission`).

GitHub 웹 편집기(또는 workflows 권한이 있는 토큰)에서 이 폴더의 `ci.yml` 을 `.github/workflows/ci.yml` 로 복사해 커밋하면 켜진다.

- 트리거: `push` main · `pull_request` · `workflow_dispatch`
- 잡 `verify`: `npm ci` → `npm run build` → 단위 101(`scripts/unit-smalltalk.mjs`) → `next start` → E2E 131(`scripts/e2e.mjs`, 무키 조건)
- 켜면 `docs/WEEKLY_MAINTENANCE.md` 의 CI 시간(`ci_p90_minutes` 5분 예산)을 실측할 수 있다.
