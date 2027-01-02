import { betterAuth } from "better-auth";
import { lastLoginMethod } from "better-auth/plugins";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import dns from "node:dns";
import { createAuthHooks } from "./authHelpers";

if (!process.env.VERCEL) dns.setServers(["8.8.8.8", "8.8.4.4"]); // Fixes Windows / ISP MongoDB SRV DNS lookup

const client = new MongoClient(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017");
const db = client.db("Mr_Tech_World");
const {
    claimInviteTokenAndAssignRole,
    syncMissingProfileFromGoogle,
    ensureUserNotBlockedBeforeSession,
    revokeUserSessions,
    touchUserLastActive,
    touchUserLastActiveFromSession,
} = createAuthHooks(db);

export { touchUserLastActive, revokeUserSessions };

export const auth = betterAuth({
    onAPIError: {
        errorURL: "/sign-in",
    },
    emailAndPassword: {
        enabled: true,
    },
    socialProviders: {
        google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
    },
    user: {
        additionalFields: {
            role: {
                type: "string",
                required: false,
                defaultValue: "staff",
                input: false,
            },
            isBlock: {
                type: "boolean",
                required: false,
                defaultValue: false,
                input: false,
            },
            lastActiveAt: {
                type: "date",
                required: false,
                input: false,
            },
        },
    },
    account: {
        accountLinking: {
            enabled: true,
            trustedProviders: ["google"],
            requireLocalEmailVerified: false,
        },
    },
    databaseHooks: {
        user: {
            create: {
                before: claimInviteTokenAndAssignRole,
            },
        },
        session: {
            create: {
                before: ensureUserNotBlockedBeforeSession,
                after: touchUserLastActiveFromSession,
            },
            update: {
                after: touchUserLastActiveFromSession,
            },
            delete: {
                before: touchUserLastActiveFromSession,
            },
        },
        account: {
            create: {
                after: syncMissingProfileFromGoogle,
            },
            update: {
                after: syncMissingProfileFromGoogle,
            },
        },
    },
    database: mongodbAdapter(db, {
        client,
    }),
    plugins: [
        lastLoginMethod({
            storeInDatabase: true,
        }),
    ],
});
