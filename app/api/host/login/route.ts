import { NextResponse } from 'next/server';
import { checkPin, clearCookieHeader, cookieHeader, isHostRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: { pin?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  if (body.action === 'logout') {
    const res = NextResponse.json({ ok: true, host: false });
    res.headers.set('Set-Cookie', clearCookieHeader());
    return res;
  }

  if (!checkPin(body.pin ?? '')) {
    return NextResponse.json({ ok: false, error: 'PIN이 맞지 않습니다.' }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true, host: true });
  res.headers.set('Set-Cookie', cookieHeader());
  return res;
}

export async function GET(req: Request) {
  return NextResponse.json({ host: isHostRequest(req) });
}
