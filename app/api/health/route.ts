import { NextResponse } from 'next/server';
import { llmEnabled } from '@/lib/answer';
import { backendName, stats } from '@/lib/store';
import { FAQ, TOPICS } from '@/lib/topics';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await stats().catch(() => ({ backend: backendName(), total: 0, answered: 0, byTopic: {} }));
  return NextResponse.json(
    {
      ok: true,
      service: 'lecture-qna-kakao',
      version: '1.0.0',
      storage: s.backend,
      llm: llmEnabled() ? 'configured' : 'knowledge-base-only',
      topics: TOPICS.length,
      seededFaq: FAQ.length,
      questions: s.total,
      answered: s.answered,
      time: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
