import { NextRequest, NextResponse } from 'next/server';

/**
 * Next.js 16 Proxy (formerly Middleware)
 *
 * Performs optimistic auth checks using the `wv_session` cookie.
 * This is a presence-only check — the cookie is set client-side on login
 * and cleared on logout. Real JWT validation still happens server-side in FastAPI.
 *
 * Per Next.js docs: only read session from cookie here (no DB/API calls).
 */

// Redirect away from these if already logged in
const AUTH_ROUTES = [
  '/auth/login',
  '/auth/signup',
  '/auth/forgot-password',
];

// Always publicly accessible (no redirect)
const PUBLIC_PREFIXES = [
  '/',
  '/about',
  '/auth/callback',
];

// Require a session cookie to access
const PROTECTED_PREFIXES = [
  '/detect',
  '/map',
  '/hotspots',
  '/reports',
  '/stats',
  '/submit',
  '/my-reports',
  '/profile',
  '/notifications',
  '/cleanup',
  '/admin',
  '/history',
  '/models',
  '/impact',
  '/campaigns',
  '/watch-zones',
  // /complete-profile requires a session (can't set up profile without being logged in)
  '/complete-profile',
];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip Next.js internals and static assets
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // Optimistic check: presence of session cookie
  const hasSession = !!req.cookies.get('wv_session')?.value;

  // Already logged in → redirect away from auth pages to home
  if (hasSession && AUTH_ROUTES.includes(pathname)) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  // Protected route → must have session cookie
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  if (isProtected && !hasSession) {
    const loginUrl = new URL('/auth/login', req.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
