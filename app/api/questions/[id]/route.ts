import { NextResponse } from 'next/server';
import { isHostRequest } from '@/lib/auth';
import { updateQuestion } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** 고정(Pinned)·답변완료 표시 토글 — PIN 세션 필요 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isHostRequest(req)) {
    return NextResponse.json({ error: '강사 인증이 필요합니다.' }, { status: 401 });
  }
  const { id } = await ctx.params;

  let body: { pinned?: boolean; answered?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const patch: { pinned?: boolean; answered?: boolean } = {};
  if (typeof body.pinned === 'boolean') patch.pinned = body.pinned;
  if (typeof body.answered === 'boolean') patch.answered = body.answered;
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: '변경할 값이 없습니다.' }, { status: 400 });
  }

  const updated = await updateQuestion(id, patch);
  if (!updated) return NextResponse.json({ error: '질문을 찾을 수 없습니다.' }, { status: 404 });
  return NextResponse.json({ question: updated }, { headers: { 'Cache-Control': 'no-store' } });
}
