import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const AUTH_ROUTES = ["/sign-in", "/sign-up"];

export function proxy(request) {
    const { pathname } = request.nextUrl;
    const sessionCookie = getSessionCookie(request);

    const isAuthRoute = AUTH_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    );
    const isExpiredRedirect = request.nextUrl.searchParams.get("expired") === "1";

    if (!sessionCookie && !isAuthRoute) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    if (isAuthRoute && isExpiredRedirect && sessionCookie) {
        const response = NextResponse.next();
        response.cookies.delete("better-auth.session_token");
        response.cookies.delete("__Secure-better-auth.session_token");
        return response;
    }

    if (sessionCookie && isAuthRoute && !isExpiredRedirect) {
        return NextResponse.redirect(new URL("/", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
    ],
};