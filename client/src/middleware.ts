import { NextRequest, NextResponse } from 'next/server';

// Development only: /api is proxied to the local server, which may have no
// login. Refuse domain names that a website could rebind to this machine.
export function middleware(req: NextRequest) {
  if (process.env.NODE_ENV !== 'development') return NextResponse.next();

  const name = (req.headers.get('host') ?? '').toLowerCase().replace(/:\d+$/, '');
  const allowed = (process.env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase());
  const trusted =
    !name.includes('.') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(name) ||
    name.startsWith('[') ||
    name.endsWith('.localhost') || name.endsWith('.local') || name.endsWith('.ts.net') ||
    allowed.includes(name);

  return trusted ? NextResponse.next() : new NextResponse('Untrusted host', { status: 403 });
}

export const config = { matcher: '/api/:path*' };
