import { NextResponse, type NextRequest } from 'next/server';
import { SHARED_SECURITY_HEADERS } from '@/lib/securityHeaders';

export function proxy(request: NextRequest) {
  const response = NextResponse.next();

  for (const header of SHARED_SECURITY_HEADERS) {
    response.headers.set(header.key, header.value);
  }

  if (request.nextUrl.pathname.startsWith('/api/')) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|offline\\.html|icons/).*)',
  ],
};
