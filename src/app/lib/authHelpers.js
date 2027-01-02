import { APIError } from "better-auth/api";
import { ObjectId } from "mongodb";

export const INVITE_TOKEN_COOKIE = "signup_invite_token";
export const BLOCKED_ACCOUNT_MESSAGE =
    "Your account has been blocked. Please contact an administrator.";

const readCookieFromContext = (context, cookieName) => {
    const direct = context?.getCookie?.(cookieName);
    if (direct) return direct;

    const cookieHeader =
        context?.headers?.get?.("cookie") ||
        context?.request?.headers?.get?.("cookie") ||
        "";
    if (!cookieHeader) return "";

    for (const part of cookieHeader.split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const name = part.slice(0, idx).trim();
        if (name === cookieName) {
            const rawVal = part.slice(idx + 1).trim();
            try {
                return decodeURIComponent(rawVal);
            } catch {
                return rawVal;
            }
        }
    }
    return "";
};

/** Create Better Auth database hook callbacks bound to the given MongoDB instance. */
export function createAuthHooks(db) {
    const claimInviteTokenAndAssignRole = async (user, context) => {
        const token = String(readCookieFromContext(context, INVITE_TOKEN_COOKIE) || "").trim();
        const clearInviteCookie = () => {
            try {
                context?.setCookie?.(INVITE_TOKEN_COOKIE, "", { path: "/", maxAge: 0 });
            } catch {
                // ignore cookie clear failures outside HTTP contexts
            }
        };

        if (!token) {
            throw new APIError("FORBIDDEN", {
                message: "A valid invitation link is required to create an account.",
            });
        }

        const now = new Date();
        const claimedResult = await db.collection("signupTokens").findOneAndUpdate(
            {
                token,
                used: { $ne: true },
                status: "active",
                expiresAt: { $gt: now },
            },
            {
                $set: {
                    used: true,
                    status: "used",
                    usedAt: now,
                    usedBy: {
                        name: user?.name || "",
                        email: user?.email || "",
                    },
                },
            },
            { returnDocument: "after" }
        );

        const tokenDoc = claimedResult?.token ? claimedResult : claimedResult?.value;
        clearInviteCookie();

        if (!tokenDoc) {
            throw new APIError("FORBIDDEN", {
                message: "This invitation link is invalid, expired, or has already been used.",
            });
        }

        const assignedRole =
            String(tokenDoc.role || "staff").trim().toLowerCase() === "admin"
                ? "admin"
                : "staff";

        return {
            data: {
                ...user,
                role: assignedRole,
                isBlock: false,
            },
        };
    };

    const syncMissingProfileFromGoogle = async (account) => {
        if (!account || account.providerId !== "google" || !account.idToken || !account.userId) {
            return;
        }
        try {
            const [, payloadPart] = account.idToken.split(".");
            if (!payloadPart) return;
            const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));

            const userFilter = ObjectId.isValid(account.userId)
                ? { _id: new ObjectId(account.userId) }
                : { _id: account.userId };

            const existingUser = await db.collection("user").findOne(userFilter);
            if (!existingUser) return;

            const updates = {};
            if (!existingUser.image?.trim() && payload?.picture?.trim()) {
                updates.image = payload.picture.trim();
            }
            if (!existingUser.name?.trim() && payload?.name?.trim()) {
                updates.name = payload.name.trim();
            }

            if (Object.keys(updates).length > 0) {
                await db.collection("user").updateOne(userFilter, { $set: updates });
            }
        } catch (error) {
            console.error("Failed to sync missing Google profile fields:", error);
        }
    };

    const buildUserFilter = (userId) => {
        const rawId = String(userId || "").trim();
        if (!rawId) return null;
        return ObjectId.isValid(rawId)
            ? { $or: [{ _id: new ObjectId(rawId) }, { _id: rawId }] }
            : { _id: rawId };
    };

    const revokeUserSessions = async (userId) => {
        const rawId = String(userId || "").trim();
        if (!rawId) return { deletedCount: 0 };
        const sessionFilter = ObjectId.isValid(rawId)
            ? { $or: [{ userId: new ObjectId(rawId) }, { userId: rawId }] }
            : { userId: rawId };
        const result = await db.collection("session").deleteMany(sessionFilter);
        return { deletedCount: result?.deletedCount || 0 };
    };

    const ensureUserNotBlockedBeforeSession = async (session, context) => {
        const userFilter = buildUserFilter(session?.userId);
        if (!userFilter) return;

        const userDoc = await db.collection("user").findOne(userFilter, {
            projection: { isBlock: 1 },
        });

        if (userDoc?.isBlock === true) {
            try {
                context?.setCookie?.(INVITE_TOKEN_COOKIE, "", { path: "/", maxAge: 0 });
            } catch {
                // ignore cookie clear failures outside HTTP contexts
            }
            await revokeUserSessions(session.userId).catch(() => {});
            throw new APIError("FORBIDDEN", {
                code: "USER_BLOCKED",
                message: BLOCKED_ACCOUNT_MESSAGE,
            });
        }
    };

    const touchUserLastActive = async (userId) => {
        if (!userId) return;
        try {
            const userFilter = buildUserFilter(userId);
            if (!userFilter) return;
            await db.collection("user").updateOne(userFilter, {
                $set: { lastActiveAt: new Date() },
            });
        } catch (error) {
            console.error("Failed to update user lastActiveAt:", error);
        }
    };

    const touchUserLastActiveFromSession = async (session) => {
        if (session?.userId) {
            await touchUserLastActive(session.userId);
        }
    };

    return {
        claimInviteTokenAndAssignRole,
        syncMissingProfileFromGoogle,
        ensureUserNotBlockedBeforeSession,
        revokeUserSessions,
        touchUserLastActive,
        touchUserLastActiveFromSession,
    };
}
