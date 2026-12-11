import QRCode from 'qrcode';

export const runtime = 'nodejs';

/** 보드 주소 QR — 강연장 화면에서 청중이 찍어 들어오는 용도 */
export async function GET(req: Request) {
  const text = new URL(req.url).searchParams.get('text') ?? '';
  if (!text) return new Response('missing text', { status: 400 });

  try {
    const svg = await QRCode.toString(text.slice(0, 300), {
      type: 'svg',
      margin: 1,
      width: 168,
      errorCorrectionLevel: 'M',
      color: { dark: '#14181b', light: '#ffffff' },
    });
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  } catch {
    return new Response('qr error', { status: 500 });
  }
}
