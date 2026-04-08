import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Next.js Middleware proxy for server-side route protection.
 * 
 * Reads the `wv_role` cookie (set by backend) to determine user state:
 * - No cookie → user is not authenticated
 * - "pending_reporter" → reporter awaiting admin verification
 * - "user" | "reporter" | "admin" → authenticated with that role
 * 
 * This provides server-side route guards to:
 * 1. Prevent flicker on protected pages (redirect happens before render)
 * 2. Lock pending reporters to /pending-verification
 * 3. Redirect unauthenticated users to /auth/login
 * 4. Enforce role-based access control
 */

const PENDING_PATH = '/pending-verification';

// Routes that require authentication
const PROTECTED_ROUTES = [
  '/map',
  '/detect',
  '/video-scan',
  '/hotspots',
  '/reports',
  '/stats',
  '/submit',
  '/my-reports',
  '/admin',
  '/profile',
  '/notifications',
  '/complete-profile',
  '/pending-verification',
];

// Routes that pending reporters can access
const PENDING_REPORTER_ALLOWED = new Set([
  '/',
  '/pending-verification',
  '/complete-profile',
  '/about',
]);

// Routes only accessible to specific roles
const ROLE_RESTRICTED_ROUTES: Record<string, string[]> = {
  '/admin': ['admin'],
  '/submit': ['reporter', 'admin'],
  '/my-reports': ['reporter', 'admin'],
  '/video-scan': ['reporter', 'admin'],
  '/hotspots': ['reporter', 'admin'],
  '/reports': ['reporter', 'admin'],
  '/stats': ['reporter', 'admin'],
};

// Default redirect destinations by role
const ROLE_HOME: Record<string, string> = {
  admin: '/admin',
  reporter: '/submit',
  user: '/map',
  pending_reporter: '/pending-verification',
};

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // Get role from cookie (set by backend on login/signup/refresh)
  const roleCookie = request.cookies.get('wv_role')?.value;
  const hasAccessToken = request.cookies.has('wv_access_token');
  
  // Determine if user is authenticated
  const isAuthenticated = hasAccessToken && roleCookie;
  const isPendingReporter = roleCookie === 'pending_reporter';
  const role = roleCookie || 'user';

  // Check if current route is protected
  const isProtectedRoute = PROTECTED_ROUTES.some(route => 
    pathname === route || pathname.startsWith(route + '/')
  );

  // Handle unauthenticated users on protected routes
  if (isProtectedRoute && !isAuthenticated) {
    // Allow access to auth pages
    if (pathname.startsWith('/auth/')) {
      return NextResponse.next();
    }
    // Redirect to login with return URL
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/auth/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Handle pending reporters - lock them to allowed pages only
  if (isPendingReporter) {
    if (PENDING_REPORTER_ALLOWED.has(pathname) || pathname.startsWith('/auth/')) {
      return NextResponse.next();
    }
    
    // Redirect document (HTML) requests to pending page; let all other
    // assets (JS, CSS, fonts, images, _next/*) pass through unblocked.
    const accept = request.headers.get('accept') || '';
    const isDocumentRequest = accept.includes('text/html');

    if (isDocumentRequest) {
      const url = request.nextUrl.clone();
      url.pathname = PENDING_PATH;
      return NextResponse.redirect(url);
    }

    // Pass through CSS/JS/font/image requests — never block them.
    return NextResponse.next();
  }

  // Handle role-based route restrictions
  const restrictedRoles = ROLE_RESTRICTED_ROUTES[pathname];
  if (restrictedRoles && isAuthenticated) {
    if (!restrictedRoles.includes(role)) {
      // Redirect to their role's home page
      const home = ROLE_HOME[role] || '/map';
      const url = request.nextUrl.clone();
      url.pathname = home;
      return NextResponse.redirect(url);
    }
  }

  // Redirect authenticated users away from auth pages (except callback)
  if (isAuthenticated && pathname.startsWith('/auth/') && !pathname.includes('/callback')) {
    const home = ROLE_HOME[role] || '/map';
    const url = request.nextUrl.clone();
    url.pathname = home;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Note: proxyConfig kept for reference but must be duplicated in middleware.ts
// because Next.js requires config to be statically defined at compile-time
export const proxyConfig = {
  matcher: ['/((?!api|_next|favicon\\.ico|.*\\..*).*)',],
};
