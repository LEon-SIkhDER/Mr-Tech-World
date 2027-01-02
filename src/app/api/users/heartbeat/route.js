import { NextResponse } from "next/server";
import { auth, revokeUserSessions, touchUserLastActive } from "@/app/lib/auth";
import { BLOCKED_ACCOUNT_MESSAGE } from "@/app/lib/authHelpers";

export async function POST(request) {
    try {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user?.id) {
            return NextResponse.json({ ok: false }, { status: 401 });
        }

        if (session.user.isBlock) {
            await revokeUserSessions(session.user.id).catch(() => {});
            return NextResponse.json(
                { ok: false, blocked: true, message: BLOCKED_ACCOUNT_MESSAGE },
                { status: 403 }
            );
        }

        await touchUserLastActive(session.user.id);
        return NextResponse.json({
            ok: true,
            lastActiveAt: new Date().toISOString(),
        });
    } catch (error) {
        console.error("Heartbeat error:", error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}
