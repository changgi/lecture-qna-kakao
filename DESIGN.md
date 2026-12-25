# lecture-qna-kakao — 디자인 규칙 (DESIGN.md)

> 화면의 색 · 글꼴 · 간격 · 컴포넌트를 이 문서의 토큰만으로 정한다. 상세 점검은 `design-md` 스킬을 쓴다.
> 최종 갱신: 2026-12-25 · 원본: `app/globals.css` `:root`

## 색 (Color)

| 토큰 | 값 | 쓰임 |
|---|---|---|
| `--kakao` | `#fee500` | 청중 질문 말풍선 `.bubble.q`, 스텝 번호, 프로젝터 강조 |
| `--kakao-press` | `#f2d900` | 카카오색 눌림 |
| `--chat-bg` | `#b2c7d9` | 카카오톡 채팅방 배경 |
| `--ink` | `#14181b` | 본문 글자 |
| `--ink-soft` | `#2f3a42` | 보조 본문 |
| `--muted` | `#44535f` | 설명 글 |
| `--muted-2` | `#5d6e7c` | 가장 약한 글자(메타) |
| `--line` | `#e3e8ed` | 구분선·테두리 |
| `--panel` | `#ffffff` | 카드·채팅 패널 |
| `--page` | `#e9eef2` | 페이지 바탕 |
| `--blue` | `#1d4ed8` | 강조·포커스 링·강사 답변 |
| `--blue-soft` | `#e8efff` | 파랑 배지 바탕 |
| `--teal` | `#0f766e` | 강사·브랜드 보조 |
| `--teal-soft` | `#e5f4f1` | 청록 배지 바탕 |
| `--amber` | `#a45b09` | 주제 앰버 |
| `--amber-soft` | `#fdf2e2` | 앰버 배지 바탕 |
| `--slate` | `#46586b` | 주제 슬레이트 |
| `--slate-soft` | `#edf1f5` | 슬레이트 배지 바탕 |
| `--danger` | `#b42318` | 오류 문구 `.send-error` |

- 주제 배지 글자색: `.badge.tone-blue` `#16309c` · `.tone-teal` `#0b5b55` · `.tone-amber` `#8a4a05` · `.tone-slate` `#3c4f63` (각각 `-soft` 바탕 위).
- 강사 답변 말풍선 `.bubble.tutor` — 흰 바탕 + `1.5px #c7d8ff` 테두리 + 왼쪽 `4px #2f6bff`.
- 고정 공지 `.notice` — `#fffbe6` 바탕 · `#f3e6a8` 선 · `#5a4a00` 글자 · 라벨 `#f2d900`.
- 프로젝터 모드 `body.proj` — 바탕 `#0b1117`, 채팅 본문 `#0e1620`, 헤더 `#101a23`, 테두리 `#1f2b36`, 글자 `#f8fafc`, 보조 `#9fb2c1`·`#c8d6e2`, 메타 `#93a7b7`, 토글 `#16222c`. 강조는 `--kakao`.

## 글꼴 (Font)

- 가족: `--font: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Segoe UI', Roboto, sans-serif` · 코드 `ui-monospace, SFMono-Regular, Menlo, monospace` (`/setup`).
- 크기 단계: 말풍선 14px(프로젝터 19px, 모바일 프로젝터 16px) · 채팅 제목 `h1` 16px(프로젝터 21px) · 좌측 패널 제목 22px · 버튼·칩 12.5~13.5px · 메타 10~12px · `/setup` 문서 h1 30px(모바일 24px) · h2 17px · 본문 14px.
- 굵기: 500~800. 제목 700~800, 본문 400~500, 배지 800. 제목 자간 `-0.02em`~`-0.03em`.

## 간격 (Spacing)

- 4px 배수를 기본으로 한다: 4 · 8 · 10 · 12 · 14 · 16 · 18 · 22 · 26 · 28 · 40px.
- 레이아웃: `.shell` 2단 `348px minmax(0, 1fr)` · gap 26px · max-width 1320px · padding 28px 28px 40px · 좌측 `.side` sticky top 28px.
- 카드: `.side-card` padding 22px · radius 22px(`--radius-lg`) · `.chat` height `calc(100vh - 68px)` · min-height 620px.
- 말풍선: padding 9px 12px · radius 14px(`--radius`) · 꼬리 쪽 radius 4px · `.msg-col` max-width 78%.
- 반응형: `max-width: 1080px` → 1단(최대 780px) · `max-width: 520px` → `.shell` padding 0, 채팅 전체 화면, 말풍선 14px.
- 프로젝터: `.chat-body` padding 26px 34px 34px · `.msg-col` max-width 82%.

## 컴포넌트 (Component)

- **말풍선 `.bubble`** — 기본 흰 바탕, 청중 질문 `.q` 는 카카오 노랑(`#1a1a1a` 글자), AI `.a`, 강사 `.tutor`, 예상 Q&A `.faq-q`. `white-space: pre-wrap`, `overflow-wrap: anywhere`, 3줄 접기 `.clamped`.
- **아바타 `.avatar`** — 36px · radius 12px. 기본 `#5b7f96` · `.ai` 파랑 그라디언트 · `.tutor` 청록 · `.faq` 앰버. `aria-hidden`.
- **필터 칩 `.chip` · 토글 `.toggle-btn`** — min-height 32px · radius 999px · `aria-pressed=true` 이면 `#1f2937` 바탕 흰 글자(주제 칩은 `--blue`/`--teal`/`--amber`/`--slate`). hover `.chip:hover` `#f6f8fa`.
- **입력창 `.composer input`** — radius 999px · `:focus` 테두리. `.composer select`(주제) — 520px 이하에서 숨김.
- **공지 `.notice`** · **구분선 `.divider-line`** · **배지 `.badge`**(tone-blue/teal/amber/slate · faq · live · pin) · **`.more-btn`**(`aria-expanded`) · **`.head-icon`**(34px).
- **강사 콘솔 `.host-wrap` / `.host-stat` / `.host-filters`** — PIN 로그인 폼, 질문 카드, 답변 `textarea`, 고정·답변완료 버튼.
- **연동 안내 `.doc-page`** — 최대 860px, 흰 섹션 카드 radius 16px, `pre` `#0f1720` 바탕 `#e6eef6` 글자.
- 상태: 기본 · hover · pressed(`aria-pressed`) · focus-visible · 오류(`.send-error` `--danger`). 상태는 `aria-pressed`/`aria-expanded` 로만 표시한다.

## 접근성 (Accessibility)

- 본문 대비(WCAG 2.1 AA 4.5:1 기준, 실측): `--ink`/#fff **17.85:1** · `--ink-soft` **11.64:1** · `--muted` **7.93:1** · `--muted-2` **5.27:1** · `#1a1a1a` on `--kakao` **13.61:1** · 흰 글자 on `--blue` **6.70:1** / `--teal` **5.47:1** / `--amber` **5.15:1** / `--slate` **7.32:1** · 프로젝터 `#f8fafc` on `#101a23` **16.81:1** · `#9fb2c1` **8.05:1** · `#c8d6e2` on `#0e1620` **12.28:1**.
- 초점 표시: `:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; border-radius: 6px; }`.
- 스크린리더: `.sr-only` 라벨(질문 주제 선택 · 질문 입력 · PIN · 강사 답변 입력), 아바타 `aria-hidden`, 채팅 본문 `aria-live="polite"`, 필터 `role="group" aria-label="질문 필터"`, 토글 `aria-pressed`.
- 모션: `@media (prefers-reduced-motion: reduce)` 에서 애니메이션·전환·스크롤 제거.
- 언어·뷰포트: `<html lang="ko">`, `width=device-width, initial-scale=1`, `themeColor #FEE500`. 이미지 대체 텍스트: 보드 QR `alt="이 보드 주소 QR 코드"`.
