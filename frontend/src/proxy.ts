import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PENDING_PATH = '/pending-verification';

const ALLOWED = new Set([
  PENDING_PATH,
  '/complete-profile',
]);

export default function proxy(request: NextRequest) {
  const role = request.cookies.get('wv_role')?.value;
  if (role !== 'pending_reporter') return NextResponse.next();

  const { pathname } = request.nextUrl;

  if (ALLOWED.has(pathname) || pathname.startsWith('/auth/')) {
    return NextResponse.next();
  }

  const accept = request.headers.get('accept') || '';
  const isDocumentRequest = accept.includes('text/html');

  if (isDocumentRequest) {
    const url = request.nextUrl.clone();
    url.pathname = PENDING_PATH;
    return NextResponse.redirect(url);
  }

  return new NextResponse(null, { status: 204 });
}

export const proxyConfig = {
  matcher: ['/((?!api|_next|favicon\\.ico|.*\\..*).*)',],
};
