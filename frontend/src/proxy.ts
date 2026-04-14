import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Next.js Middleware for route protection.
 *
 * Cookie `wv_role` values set by backend:
 *   "pending_reporter" | "reporter" | "user" | "admin"
 *
 * Rules:
 *   - pending_reporter → only /pending-verification (all else redirects there)
 *   - reporter         → only /reporter/* (all else redirects to /reporter)
 *   - admin            → only /admin/*
 *   - user             → public + /map, /detect etc. — NOT /reporter/* or /admin/*
 *   - unauthenticated  → public pages only, protected → /auth/login
 */

// Pages anyone (including unauthenticated) can access
const PUBLIC_PATHS = new Set(['/', '/about', '/auth/login', '/auth/signup', '/auth/callback', '/suspended', '/verification-revoked']);

// Pages only pending / revoked reporters can access
const PENDING_ONLY = new Set(['/pending-verification', '/complete-profile', '/verification-revoked']);

// Pages verified reporters used to use — now all inside /reporter/*
// If a verified reporter hits these, redirect to /reporter equivalent
const LEGACY_REPORTER_PATHS: Record<string, string> = {
  '/submit':        '/reporter/submit',
  '/my-reports':    '/reporter/my-reports',
  '/video-scan':    '/reporter/video-scan',
  '/hotspots':      '/reporter/hotspots',
  '/watch-zones':   '/reporter/watch-zones',
  '/cleanup':       '/reporter/cleanup',
  '/campaigns':     '/reporter/campaigns',
  '/impact':        '/reporter/impact',
  '/notifications': '/reporter/notifications',
  '/map':           '/reporter/map',
};

// Routes that require authentication (any role)
const PROTECTED_PREFIXES = [
  '/reporter',
  '/admin',
  '/pending-verification',
  '/complete-profile',
  '/map',
  '/detect',
  '/video-scan',
  '/hotspots',
  '/reports',
  '/stats',
  '/submit',
  '/my-reports',
  '/notifications',
  '/cleanup',
  '/campaigns',
  '/impact',
  '/watch-zones',
  '/profile',
];

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'));
}

function redirect(request: NextRequest, to: string) {
  const url = request.nextUrl.clone();
  url.pathname = to;
  url.search = '';
  return NextResponse.redirect(url);
}

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Safety guard: always pass through Next.js internals and static assets
  // (the matcher should handle this, but this is defense-in-depth)
  if (pathname.startsWith('/_next') || pathname.startsWith('/favicon') || /\.[a-z0-9]+$/i.test(pathname)) {
    return NextResponse.next();
  }

  // ── Suspended account — lock to /suspended and allow logout only ───────
  const isSuspended = request.cookies.get('wv_suspended')?.value === '1';
  if (isSuspended) {
    if (pathname === '/suspended' || pathname.startsWith('/auth/')) return NextResponse.next();
    return redirect(request, '/suspended');
  }

  const roleCookie = request.cookies.get('wv_role')?.value;
  const hasToken = request.cookies.has('wv_access_token');
  const profileComplete = request.cookies.get('wv_profile_complete')?.value;
  const isAuthenticated = !!(hasToken && roleCookie);
  const role = roleCookie ?? null;

  // Always allow auth flow pages
  if (pathname.startsWith('/auth/')) return NextResponse.next();
  // Always allow public paths
  if (PUBLIC_PATHS.has(pathname)) {
    // Redirect already-authenticated users away from login
    if (isAuthenticated) {
      if (role === 'pending_reporter') return redirect(request, '/pending-verification');
      if (role === 'reporter') return redirect(request, '/reporter');
      if (role === 'admin') return redirect(request, '/admin');
    }
    return NextResponse.next();
  }

  // ── Unauthenticated ────────────────────────────────────────────
  if (!isAuthenticated && isProtected(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/auth/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!isAuthenticated) return NextResponse.next();

  // ── Profile incomplete — lock to /complete-profile ─────────────
  // wv_profile_complete=0 means the user signed up but hasn't submitted
  // the complete-profile form yet. Block all other pages.
  if (profileComplete === '0' && role !== 'pending_reporter') {
    if (pathname !== '/complete-profile') return redirect(request, '/complete-profile');
    return NextResponse.next();
  }

  // ── pending_reporter ───────────────────────────────────────────
  if (role === 'pending_reporter') {
    if (PENDING_ONLY.has(pathname)) return NextResponse.next();
    const accept = request.headers.get('accept') ?? '';
    if (accept.includes('text/html')) return redirect(request, '/pending-verification');
    return NextResponse.next();
  }

  // ── revoked_reporter ───────────────────────────────────────────
  if (role === 'revoked_reporter') {
    if (PENDING_ONLY.has(pathname)) return NextResponse.next();
    const accept = request.headers.get('accept') ?? '';
    if (accept.includes('text/html')) return redirect(request, '/verification-revoked');
    return NextResponse.next();
  }

  // ── verified reporter ──────────────────────────────────────────
  if (role === 'reporter') {
    // Allow all /reporter/* pages
    if (pathname.startsWith('/reporter')) return NextResponse.next();
    // Redirect legacy reporter paths to their /reporter/* equivalents
    const legacyTarget = LEGACY_REPORTER_PATHS[pathname];
    if (legacyTarget) {
      const accept = request.headers.get('accept') ?? '';
      if (accept.includes('text/html')) return redirect(request, legacyTarget);
    }
    // Redirect home page and any other page to /reporter
    const accept = request.headers.get('accept') ?? '';
    if (accept.includes('text/html') && isProtected(pathname)) {
      return redirect(request, '/reporter');
    }
    return NextResponse.next();
  }

  // ── admin ──────────────────────────────────────────────────────
  if (role === 'admin') {
    // Admin can go everywhere except reporter-only pages
    if (pathname.startsWith('/reporter') && pathname !== '/reporter') {
      return NextResponse.next(); // admins can view reporter pages if needed
    }
    return NextResponse.next();
  }

  // ── regular user ───────────────────────────────────────────────
  // Block users from /reporter/* and /admin/*
  if (pathname.startsWith('/reporter')) return redirect(request, '/map');
  if (pathname.startsWith('/admin')) return redirect(request, '/map');

  return NextResponse.next();
}

export const config = {
  // Exclude: api routes, Next.js internals, static files, uploads
  matcher: ['/((?!api|_next|uploads|favicon\\.ico|.*\\..*).*)',],
};
