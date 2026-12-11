import { NextResponse } from 'next/server';
import { isHostRequest } from '@/lib/auth';
import { updateQuestion } from '@/lib/store';
import type { Question } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** 강사 답변 등록/수정 — PIN 세션 필요 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isHostRequest(req)) {
    return NextResponse.json({ error: '강사 인증이 필요합니다.' }, { status: 401 });
  }
  const { id } = await ctx.params;

  let body: { text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const text = (body.text ?? '').trim();
  if (text.length < 1) {
    return NextResponse.json({ error: '답변 내용이 비어 있습니다.' }, { status: 400 });
  }
  if (text.length > 1200) {
    return NextResponse.json({ error: '답변은 1200자 이내로 입력해 주세요.' }, { status: 400 });
  }

  const updated: Question | null = await updateQuestion(id, {
    instructor: { text, at: new Date().toISOString() },
    answered: true,
  });

  if (!updated) return NextResponse.json({ error: '질문을 찾을 수 없습니다.' }, { status: 404 });
  return NextResponse.json({ question: updated }, { headers: { 'Cache-Control': 'no-store' } });
}
