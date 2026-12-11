import type { Metadata } from 'next';
import HostConsole from '../components/HostConsole';

export const metadata: Metadata = {
  title: '강사 답변 콘솔 — 강연 실시간 Q&A',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function HostPage() {
  return <HostConsole />;
}
