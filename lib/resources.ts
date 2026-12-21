/**
 * 공지·자료·링크 블록 — 내용 상수와 키워드 판정.
 *
 * - 값 import 없이 순수 데이터·함수만 둔다 (scripts/unit-smalltalk.mjs 가 lib/resources.ts 를 바로 불러온다)
 * - 내용은 사실만 적는다: 오늘 FIU 특강 안내와 실제로 공개(anyoneWithLink/reader)된 링크만.
 * - 강사 콘솔(/host)·PIN 같은 내부용 정보는 절대 넣지 않는다.
 */

export const LECTURE_TITLE = 'FIU 맞춤형 생성형 인공지능(AI) 활용 역량 강화';
export const LECTURE_WHEN = '2026-12-21(월) 14:00~16:00';
export const LECTURE_HOW = '전 직원 · 온나라 PC영상회의';

/** 강의 포털 — 웹 덱·실습·퀴즈·예상 Q&A */
export const LECTURE_PORTAL_URL = 'https://kofiu.archives.ai.kr/';
/** 구글 드라이브 02_전체_강의안_슬라이드 — 오프라인 완결판 PPTX (동영상 내장) */
export const OFFLINE_PPTX_URL = 'https://drive.google.com/file/d/1H0u4lmRa0GDEwz_1Ak4_-WR6eJ4-CcXh/view';
/** 구글 드라이브 — 전 장 발표 스크립트 PDF */
export const SCRIPT_PDF_URL = 'https://drive.google.com/file/d/1zClJPJgbTIhIXtml-mVg-Tcevel1AKzZ/view';
/** 구글 드라이브 02_전체_강의안_슬라이드 폴더 (PPTX·PDF·스크립트 원본) */
export const DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1nPFqMIQLL6Ppw1_BwlyKlDBVg3P7k1p6';
/** 실시간 Q&A 보드 기본 주소 (요청 호스트를 못 받았을 때만 사용) */
export const QNA_BOARD_URL = 'https://qna.archives.ai.kr';

export type ResourceIntent =
  | 'notice'
  | 'materials'
  | 'links'
  | 'hub'
  | 'portal'
  | 'board'
  | 'pptx'
  | 'script'
  | 'folder';

export const RESOURCE_INTENTS: ResourceIntent[] = [
  'notice',
  'materials',
  'links',
  'hub',
  'portal',
  'board',
  'pptx',
  'script',
  'folder',
];

export function isResourceIntent(value: unknown): value is ResourceIntent {
  return typeof value === 'string' && (RESOURCE_INTENTS as string[]).includes(value);
}

/** 소문자로 바꾸고 글자·숫자만 남긴다 — 판정용 (lib/smalltalk.ts compact 와 같은 규칙) */
export function compactKey(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const WORDS: [ResourceIntent, string[]][] = [
  ['notice', ['공지', '공지사항', '강의공지', '특강공지', '오늘공지', '당일공지', '공지확인', '공지보기', '안내', '안내사항', 'notice']],
  ['hub', ['공지자료', '공지및자료', '공지와자료', '공지자료링크', '공지링크모음', '공지랑자료']],
  [
    'materials',
    [
      '자료', '자료실', '강의자료', '강의자료실', '실습자료', '특강자료', '오늘자료', '발표자료', '강의안',
      '슬라이드', 'ppt', 'pptx', '스크립트', '발표스크립트', '자료다운',
      '자료다운로드', '다운로드', '자료모음', '자료확인', '자료보기', 'materials',
    ],
  ],
  ['links', ['링크', '링크모음', '링크주소', '바로가기', '주소', '주소모음', '링크확인', 'link', 'links']],
  ['portal', ['포털', '강의포털', '웹포털', '홈페이지', '웹덱', 'kofiu', 'kofiu포털', '자료포털']],
  ['board', ['보드', '질문보드', '실시간보드', 'qna', 'qna보드', '실시간qna', '실시간qa', '게시판']],
  ['pptx', ['자료pptx', '자료ppt', '오프라인ppt', '오프라인pptx', '오프라인완결판', '오프라인완결판pptx', '완결판', 'pptx다운', 'ppt다운']],
  ['script', ['자료스크립트', '스크립트다운', '발표스크립트pdf', '스크립트pdf', '발표스크립트다운']],
  ['folder', ['자료폴더', '드라이브', '드라이브폴더', '구글드라이브', '폴더']],
];

const EXACT: Map<string, ResourceIntent> = new Map();
for (const [intent, words] of WORDS) {
  for (const w of words) EXACT.set(compactKey(w), intent);
}

/** "자료실 보여줘", "오늘 자료 어디 있어요" 같은 짧은 부탁 표현 */
const PHRASES: { intent: ResourceIntent; re: RegExp }[] = [
  {
    intent: 'notice',
    re: /^(오늘|강의|특강)?공지(사항)?(좀)?(주세요|주세여|보여주세요|보여줘|확인|다시보기|어디있어요|어디에있어요|알려주세요)$/,
  },
  {
    intent: 'materials',
    re: /^(강의|특강|오늘|발표|실습|오프라인)?자료(실)?(좀)?(주세요|주세여|보여주세요|보여줘|열어줘|어디있어요|어디에있어요|뭐있어요|받을수있어요|받고싶어요|다운로드|다운|링크)$/,
  },
  {
    intent: 'links',
    re: /^(강의|자료|오늘)?링크(모음)?(좀)?(주세요|주세여|보여주세요|보여줘|알려주세요|어디있어요|어디에있어요|열어줘)$/,
  },
];

/**
 * 공지·자료·링크 키워드 판정.
 * 정확히 키워드이거나 짧은 부탁 표현일 때만 잡는다 — 질문 문장("자료를 어떻게 올리나요?")은 null.
 */
export function matchResourceIntent(text: string | null | undefined): ResourceIntent | null {
  const c = compactKey(text ?? '');
  if (!c || c.length > 24) return null;
  const exact = EXACT.get(c);
  if (exact) return exact;
  for (const p of PHRASES) {
    if (p.re.test(c)) return p.intent;
  }
  return null;
}
