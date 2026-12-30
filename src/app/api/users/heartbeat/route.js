import { NextResponse } from "next/server";
import { auth, touchUserLastActive } from "@/app/lib/auth";

export async function POST(request) {
    try {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session?.user?.id) {
            return NextResponse.json({ ok: false }, { status: 401 });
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
