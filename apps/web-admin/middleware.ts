import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const TOKEN_COOKIE = 'clini_voice_token';
const PUBLIC_PATHS = new Set(['/', '/forgot-password', '/reset-password', '/logo.png']);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/backend')) {
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  if (request.cookies.has(TOKEN_COOKIE)) {
    return NextResponse.next();
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/';
  loginUrl.search = '';
  const nextPath = `${pathname}${request.nextUrl.search || ''}`;
  loginUrl.searchParams.set('next', nextPath);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
