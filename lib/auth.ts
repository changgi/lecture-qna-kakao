import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'lq_host';

function secret(): string {
  return process.env.HOST_SECRET || 'lecture-qna-host-2026-12';
}

function pin(): string {
  return process.env.HOST_PIN || '1212';
}

function token(): string {
  return createHmac('sha256', secret()).update('host:v1').digest('hex').slice(0, 40);
}

export function checkPin(input: string): boolean {
  const a = Buffer.from(String(input ?? ''));
  const b = Buffer.from(pin());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function cookieHeader(): string {
  const maxAge = 60 * 60 * 12;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearCookieHeader(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function isHostRequest(req: Request): boolean {
  const raw = req.headers.get('cookie') || '';
  const found = raw
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${COOKIE}=`));
  if (!found) return false;
  const value = found.slice(COOKIE.length + 1);
  const expected = token();
  if (value.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export function pinLengthHint(): string {
  return `${pin().length}자리`;
}
