import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '강연 실시간 Q&A — 송창기',
  description:
    '카카오톡 채널로 질문하면 AI가 1차 답변, 강사가 추가 답변. 주제별 예상 Q&A와 실시간 보드를 한 화면에서.',
  applicationName: '강연 실시간 Q&A',
  openGraph: {
    title: '강연 실시간 Q&A — 송창기',
    description: '카카오톡으로 묻고, AI가 먼저 답하고, 강사가 마무리합니다.',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FEE500',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
