import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const AUTH_ROUTES = ["/sign-in", "/signUp"];

export function proxy(request) {
    const { pathname } = request.nextUrl;
    const sessionCookie = getSessionCookie(request);

    const isAuthRoute = AUTH_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    );

    // 1. Logged out -> redirect any protected route to /sign-in
    if (!sessionCookie && !isAuthRoute) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    // 2. Already logged in -> redirect away from /sign-in or /signUp to dashboard
    if (sessionCookie && isAuthRoute) {
        return NextResponse.redirect(new URL("/", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
    ],
};