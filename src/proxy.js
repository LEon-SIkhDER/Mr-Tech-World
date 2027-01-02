import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/app/lib/auth";
import { canAccessRoute } from "@/app/lib/rbac";

const AUTH_ROUTES = ["/sign-in", "/sign-up"];

const clearSessionCookies = (response) => {
    response.cookies.delete("better-auth.session_token");
    response.cookies.delete("__Secure-better-auth.session_token");
    return response;
};

export async function proxy(request) {
    const { pathname, searchParams } = request.nextUrl;
    const sessionCookie = getSessionCookie(request);

    const isAuthRoute = AUTH_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    );
    const isForceSignOutRedirect =
        searchParams.get("expired") === "1" ||
        searchParams.get("blocked") === "1" ||
        searchParams.get("error") === "USER_BLOCKED";

    if (!sessionCookie && !isAuthRoute) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    if (isAuthRoute && isForceSignOutRedirect && sessionCookie) {
        return clearSessionCookies(NextResponse.next());
    }

    if (sessionCookie && isAuthRoute && !isForceSignOutRedirect) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user) {
            return clearSessionCookies(NextResponse.next());
        }
        if (session.user.isBlock) {
            return clearSessionCookies(
                NextResponse.redirect(new URL("/sign-in?blocked=1", request.url))
            );
        }
        return NextResponse.redirect(new URL("/", request.url));
    }

    if (sessionCookie && !isAuthRoute) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user) {
            return clearSessionCookies(
                NextResponse.redirect(new URL("/sign-in?expired=1", request.url))
            );
        }
        if (session.user.isBlock) {
            return clearSessionCookies(
                NextResponse.redirect(new URL("/sign-in?blocked=1", request.url))
            );
        }
        if (!canAccessRoute(session.user.role, pathname)) {
            return NextResponse.redirect(new URL("/", request.url));
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
    ],
};