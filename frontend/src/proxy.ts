import { auth } from '@/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export default async function proxy(req: NextRequest) {
    const session = await auth();
    const { pathname } = req.nextUrl;
    const isLoginPage = pathname.startsWith('/login');
    const isApiAuth = pathname.startsWith('/api/auth');
    const isPublicAsset =
        pathname === '/manifest.webmanifest' ||
        pathname.startsWith('/icons/') ||
        pathname.startsWith('/icon');

    const isRoot = pathname === '/';

    if (!session && !isLoginPage && !isApiAuth && !isPublicAsset && !isRoot) {
        return NextResponse.redirect(new URL('/login', req.url));
    }

    if (session && isLoginPage) {
        return NextResponse.redirect(new URL('/', req.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
