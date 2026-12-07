import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const WEAK_FALLBACK_SECRET = 'super-secret-fallback-key-replace-me-in-production';

function getEdgeJwtSecret(): Uint8Array | null {
  const raw = process.env.JWT_SECRET || '';
  if (process.env.NODE_ENV === 'production') {
    if (!raw || raw.length < 32 || raw === WEAK_FALLBACK_SECRET) return null;
    return new TextEncoder().encode(raw);
  }
  return new TextEncoder().encode(raw || WEAK_FALLBACK_SECRET);
}

const PUBLIC_PAGES = new Set(['/login', '/register']);
const PUBLIC_API_PREFIXES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/logout',
  '/api/wahtermelon/status',
];

async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get('auth_token')?.value;
  if (!token) return false;
  const secret = getEdgeJwtSecret();
  if (!secret) return false;
  try {
    await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

function hasApiKeyHeader(request: NextRequest): boolean {
  const key = request.headers.get('x-api-key')?.trim();
  if (key && key.startsWith('wah_live_')) return true;
  const auth = request.headers.get('authorization')?.trim();
  return Boolean(auth && auth.toLowerCase().startsWith('bearer wah_live_'));
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith('/api/');

  if (isApi && PUBLIC_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return NextResponse.next();
  }

  const authenticated = await hasValidSession(request);

  if (PUBLIC_PAGES.has(pathname)) {
    if (authenticated) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  if (!authenticated) {
    if (isApi) {
      if (hasApiKeyHeader(request)) {
        return NextResponse.next();
      }
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete('auth_token');
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
