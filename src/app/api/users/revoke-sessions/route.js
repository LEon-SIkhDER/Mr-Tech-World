import { NextResponse } from "next/server";
import { auth, revokeUserSessions } from "@/app/lib/auth";
import { normalizeRole } from "@/app/lib/rbac";

export async function POST(request) {
    try {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user?.id || session.user.isBlock) {
            return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
        }
        if (normalizeRole(session.user.role) !== "admin") {
            return NextResponse.json({ ok: false, message: "Forbidden" }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const targetUserId = String(body?.userId || "").trim();
        if (!targetUserId) {
            return NextResponse.json({ ok: false, message: "userId is required" }, { status: 400 });
        }
        if (targetUserId === String(session.user.id)) {
            return NextResponse.json(
                { ok: false, message: "Cannot revoke your own active session" },
                { status: 400 }
            );
        }

        const { deletedCount } = await revokeUserSessions(targetUserId);
        return NextResponse.json({ ok: true, deletedCount });
    } catch (error) {
        console.error("Revoke user sessions error:", error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}
