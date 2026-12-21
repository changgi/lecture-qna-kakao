import { clamp, listCard, simpleText, type QuickReply, type SkillResponse } from './kakao';
import {
  DRIVE_FOLDER_URL,
  LECTURE_HOW,
  LECTURE_PORTAL_URL,
  LECTURE_TITLE,
  LECTURE_WHEN,
  OFFLINE_PPTX_URL,
  QNA_BOARD_URL,
  SCRIPT_PDF_URL,
  type ResourceIntent,
} from './resources';

/**
 * 📢 공지 · 📎 자료실 · 🔗 링크 모음 — 카톡 카드 응답 빌더.
 *
 * - 키워드 한 마디("공지"·"자료"·"자료실"·"강의자료"·"링크")에 바로 카드로 응답한다.
 * - 링크는 모두 공개(링크 아는 사람 누구나 읽기)로 확인된 것만 넣는다.
 * - 강사 콘솔(/host)·PIN 같은 내부용은 넣지 않는다.
 */

function boardUrl(baseUrl: string): string {
  return (baseUrl || QNA_BOARD_URL).replace(/\/$/, '');
}

function boardHost(baseUrl: string): string {
  return boardUrl(baseUrl).replace(/^https?:\/\//, '');
}

/** 📢 공지 — 오늘 FIU 특강 안내 */
export function noticeReply(baseUrl: string): SkillResponse {
  const text = [
    '📢 FIU 특강 공지',
    '',
    `「${LECTURE_TITLE}」`,
    `· 일시: ${LECTURE_WHEN}`,
    `· 방식: ${LECTURE_HOW}`,
    '',
    '· 특강 자료(오프라인 PPTX·발표 스크립트·강의 포털)는 「📎 자료실」에 모아 두었습니다.',
    '· 궁금한 점은 이 채팅으로 그대로 보내 주세요. 실시간 Q&A 보드에 익명으로 올라가고, AI 1차 답변과 강사 추가 답변을 받아 볼 수 있습니다.',
  ].join('\n');
  return simpleText(clamp(text, 940), [
    { action: 'message', label: '📎 자료실', messageText: '자료실' },
    { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: boardUrl(baseUrl) },
    { action: 'message', label: '강의 선택', messageText: '강의 선택' },
  ]);
}

/** 📎 자료실 — 강의 포털·오프라인 PPTX·발표 스크립트 PDF·드라이브 폴더 */
export function materialsReply(baseUrl: string): SkillResponse {
  const intro =
    '📎 FIU 특강 자료실\n오늘 특강 자료를 한곳에 모았습니다. 카드를 누르면 링크를 바로 안내하고, 맨 아래 버튼으로도 바로 열 수 있어요.';
  const card = listCard(
    '📎 FIU 특강 자료실',
    [
      {
        title: '① 강의 포털 — kofiu.archives.ai.kr',
        description: '웹 덱·실습·퀴즈·예상 Q&A (온라인에서 열기)',
        messageText: '자료 포털',
      },
      {
        title: '② 오프라인 PPTX — 완결판',
        description: '동영상 내장 강의안 · 구글 드라이브에서 내려받기',
        messageText: '자료 PPTX',
      },
      {
        title: '③ 발표 스크립트 PDF',
        description: '전 장 발표 스크립트 · 구글 드라이브',
        messageText: '자료 스크립트',
      },
      {
        title: '④ 드라이브 자료 폴더',
        description: '02_전체_강의안_슬라이드 — PPTX·PDF·스크립트 원본',
        messageText: '자료 폴더',
      },
    ],
    [
      { action: 'webLink', label: '🏠 강의 포털', webLinkUrl: LECTURE_PORTAL_URL },
      { action: 'webLink', label: '📊 오프라인 PPTX', webLinkUrl: OFFLINE_PPTX_URL },
      { action: 'webLink', label: '📄 발표 스크립트', webLinkUrl: SCRIPT_PDF_URL },
      { action: 'webLink', label: '📁 자료 폴더', webLinkUrl: DRIVE_FOLDER_URL },
      { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
      { action: 'message', label: '📢 공지', messageText: '공지' },
    ]
  );
  return {
    version: '2.0',
    template: {
      outputs: [{ simpleText: { text: intro } }, ...card.template.outputs],
      quickReplies: card.template.quickReplies,
    },
  };
}

/** 🔗 링크 모음 — 강의 포털·실시간 Q&A 보드·드라이브 자료 폴더 */
export function linksReply(baseUrl: string): SkillResponse {
  const board = boardUrl(baseUrl);
  return listCard(
    '🔗 강의 링크 모음',
    [
      {
        title: '① 강의 포털 — kofiu.archives.ai.kr',
        description: '웹 덱·실습·퀴즈·예상 Q&A·프롬프트 모음',
        messageText: '자료 포털',
      },
      {
        title: '② 실시간 Q&A 보드',
        description: `${boardHost(baseUrl)} — 채팅 질문과 AI·강사 답변을 보는 보드`,
        messageText: '질문 보드',
      },
      {
        title: '③ 드라이브 자료 폴더',
        description: '오프라인 PPTX·발표 스크립트·강의안 파일',
        messageText: '자료 폴더',
      },
    ],
    [
      { action: 'webLink', label: '🏠 강의 포털', webLinkUrl: LECTURE_PORTAL_URL },
      { action: 'webLink', label: '💬 Q&A 보드', webLinkUrl: board },
      { action: 'webLink', label: '📁 자료 폴더', webLinkUrl: DRIVE_FOLDER_URL },
      { action: 'message', label: '📎 자료실', messageText: '자료실' },
      { action: 'message', label: '📢 공지', messageText: '공지' },
    ]
  );
}

/** 📎 공지·자료 — 세 카드로 가는 허브 (첫 화면 버튼이 하나일 때) */
export function resourceHubReply(_baseUrl: string): SkillResponse {
  return listCard(
    '📎 공지·자료·링크',
    [
      { title: '📢 공지', description: 'FIU 특강 일시·방식·질문 방법 안내', messageText: '공지' },
      { title: '📎 자료실', description: '강의 포털·오프라인 PPTX·발표 스크립트·자료 폴더', messageText: '자료실' },
      { title: '🔗 링크 모음', description: '강의 포털·실시간 Q&A 보드·드라이브 자료 폴더', messageText: '링크 모음' },
    ],
    [
      { action: 'message', label: '📢 공지', messageText: '공지' },
      { action: 'message', label: '📎 자료실', messageText: '자료실' },
      { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
      { action: 'message', label: '강의 선택', messageText: '강의 선택' },
    ]
  );
}

/** 자료 카드 항목을 눌렀을 때 — 해당 링크를 바로 안내한다 */
function singleLinkReply(opts: {
  heading: string;
  url: string;
  desc: string;
  openLabel: string;
  baseUrl: string;
}): SkillResponse {
  const text = `${opts.heading}\n\n${opts.url}\n\n${opts.desc}`;
  const quickReplies: QuickReply[] = [
    { action: 'webLink', label: opts.openLabel, webLinkUrl: opts.url },
    { action: 'message', label: '📎 자료실', messageText: '자료실' },
    { action: 'message', label: '🔗 링크 모음', messageText: '링크 모음' },
    { action: 'webLink', label: '실시간 Q&A 웹 보기', webLinkUrl: boardUrl(opts.baseUrl) },
  ];
  return simpleText(clamp(text, 940), quickReplies);
}

/** 의도별 카드 응답 */
export function resourceReply(intent: ResourceIntent, baseUrl: string): SkillResponse {
  switch (intent) {
    case 'notice':
      return noticeReply(baseUrl);
    case 'materials':
      return materialsReply(baseUrl);
    case 'links':
      return linksReply(baseUrl);
    case 'hub':
      return resourceHubReply(baseUrl);
    case 'portal':
      return singleLinkReply({
        heading: '🏠 강의 포털',
        url: LECTURE_PORTAL_URL,
        desc: '웹 덱·실습·퀴즈·예상 Q&A를 온라인에서 볼 수 있습니다.',
        openLabel: '포털 열기',
        baseUrl,
      });
    case 'board':
      return singleLinkReply({
        heading: '💬 실시간 Q&A 보드',
        url: boardUrl(baseUrl),
        desc: '채팅으로 보낸 질문과 AI·강사 답변을 카톡 화면처럼 보는 보드입니다.',
        openLabel: '보드 열기',
        baseUrl,
      });
    case 'pptx':
      return singleLinkReply({
        heading: '📊 오프라인 PPTX — 완결판',
        url: OFFLINE_PPTX_URL,
        desc: '구글 드라이브에서 열어 내려받을 수 있는 오프라인용 강의안입니다.',
        openLabel: 'PPTX 열기',
        baseUrl,
      });
    case 'script':
      return singleLinkReply({
        heading: '📄 발표 스크립트 PDF',
        url: SCRIPT_PDF_URL,
        desc: '전 장 발표 스크립트 PDF입니다. 구글 드라이브에서 열립니다.',
        openLabel: 'PDF 열기',
        baseUrl,
      });
    case 'folder':
      return singleLinkReply({
        heading: '📁 드라이브 자료 폴더',
        url: DRIVE_FOLDER_URL,
        desc: '02_전체_강의안_슬라이드 폴더 — 오프라인 PPTX·발표 스크립트·강의안 원본.',
        openLabel: '폴더 열기',
        baseUrl,
      });
    default:
      return resourceHubReply(baseUrl);
  }
}
