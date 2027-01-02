'use client'
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useState } from 'react';
import { Ban, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { authClient, useSession } from '../lib/auth-client';

const BLOCKED_ACCOUNT_MESSAGE =
    "Your account has been blocked. Please contact an administrator.";

const SignInContent = () => {
    const { refetch } = useSession();
    const searchParams = useSearchParams();
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [blockedError, setBlockedError] = useState("");
    const router = useRouter();

    const isBlockedFromUrl =
        searchParams.get("blocked") === "1" ||
        searchParams.get("error") === "USER_BLOCKED";
    const rawErrorDesc = searchParams.get("error_description") || "";
    const urlBlockedMessage = isBlockedFromUrl
        ? rawErrorDesc.trim() || BLOCKED_ACCOUNT_MESSAGE
        : "";
    const activeBlockedMessage = blockedError || urlBlockedMessage;

    const handleSingIn = async (e) => {
        e.preventDefault();
        setBlockedError("");
        setLoading(true);
        try {
            const formData = Object.fromEntries(new FormData(e.target));
            formData.rememberMe = formData.remember === "on";
            delete formData.remember;

            const { data, error } = await authClient.signIn.email(formData);
            if (error) {
                const isBlockedErr =
                    error.code === "USER_BLOCKED" ||
                    /blocked/i.test(String(error.message || ""));
                if (isBlockedErr) {
                    setBlockedError(error.message || BLOCKED_ACCOUNT_MESSAGE);
                }
                toast.error(error.message || error.statusText || "Something went wrong");
                return;
            }
            if (data) {
                await refetch();
                router.push("/");
            } else {
                toast.error("Sign in failed. Please try again.");
            }
        } catch (err) {
            toast.error(err?.message || "Network error. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignIn = async () => {
        setBlockedError("");
        setGoogleLoading(true);
        try {
            const { error } = await authClient.signIn.social({
                provider: "google",
                callbackURL: "/",
                errorCallbackURL: "/sign-in",
            });
            if (error) {
                toast.error(error.message || error.statusText || "Failed to continue with Google");
                setGoogleLoading(false);
            }
        } catch (err) {
            toast.error(err?.message || "Network error. Please try again.");
            setGoogleLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4">
            <div className="w-full max-w-md">

                {/* Card */}
                <div className="card bg-base-100 shadow-xl border border-base-200">
                    <div className="card-body p-8 gap-0">

                        {/* Header */}
                        <div className="flex flex-col items-center mb-8 gap-3">
                            <div className="p-1 rounded-2xl shadow-sm">
                                <Image src="/logo.jpeg" alt="Mr Tech World Logo" width={56} height={56} className="rounded-xl" />
                            </div>
                            <div className="text-center">
                                <h1 className="text-2xl font-bold text-base-content tracking-tight">Welcome back</h1>
                                <p className="text-sm text-base-content/50 mt-1">Sign in to your account</p>
                            </div>
                        </div>

                        {activeBlockedMessage && (
                            <div
                                role="alert"
                                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
                            >
                                <Ban size={16} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
                                <div className="space-y-0.5">
                                    <p className="font-bold text-rose-800">Account Blocked</p>
                                    <p className="leading-relaxed">{activeBlockedMessage}</p>
                                </div>
                            </div>
                        )}

                        {/* Form */}
                        <form onSubmit={handleSingIn} className="space-y-4">

                            {/* Email */}
                            <div className="form-control gap-1.5">
                                <label className="label py-0" htmlFor="email">
                                    <span className="label-text text-sm font-medium text-base-content/80">Email Address</span>
                                </label>
                                <input id="email" name="email" type="email" placeholder="john@example.com" className="input input-bordered w-full focus:border-blue-400 focus:outline-none transition-colors duration-150" required />
                            </div>

                            {/* Password & Forgot Password */}
                            <div className="form-control gap-1.5">
                                <div className="flex items-center justify-between">
                                    <label className="label py-0" htmlFor="password">
                                        <span className="label-text text-sm font-medium text-base-content/80">Password</span>
                                    </label>
                                    <Link href="/forgot-password" className="text-xs text-blue-600 font-medium hover:underline">
                                        Forgot password?
                                    </Link>
                                </div>
                                <div className="relative">
                                    <input
                                        id="password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
                                        className="input input-bordered w-full pr-10 focus:border-blue-400 focus:outline-none transition-colors duration-150"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/50 hover:text-base-content transition-colors cursor-pointer"
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            {/* Remember me */}
                            <div className="flex items-center justify-between pt-1">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" name="remember" className="checkbox checkbox-sm checkbox-primary rounded" />
                                    <span className="text-xs text-base-content/70">Remember me</span>
                                </label>
                            </div>

                            {/* Submit */}
                            <button type="submit" className="btn w-full bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm mt-2">
                                {
                                    loading ?
                                        <span className="loading loading-spinner loading-md"></span> :
                                        "Sign In"
                                }
                            </button>
                        </form>

                        {/* Divider */}
                        <div className="divider text-xs text-base-content/30 my-5">OR</div>

                        {/* Continue with Google */}
                        <button
                            type="button"
                            onClick={handleGoogleSignIn}
                            disabled={loading || googleLoading}
                            className="btn btn-outline w-full border-base-300 hover:bg-base-200 hover:border-base-300 text-base-content font-medium gap-2.5"
                        >
                            {googleLoading ? (
                                <span className="loading loading-spinner loading-sm"></span>
                            ) : (
                                <>
                                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                                        <path
                                            fill="#4285F4"
                                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                        />
                                        <path
                                            fill="#34A853"
                                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                        />
                                        <path
                                            fill="#FBBC05"
                                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                        />
                                        <path
                                            fill="#EA4335"
                                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                        />
                                    </svg>
                                    <span>Continue with Google</span>
                                </>
                            )}
                        </button>





                    </div>
                </div>

                {/* Footer note */}
                <p className="text-center text-xs text-base-content/30 mt-6">
                    © {new Date().getFullYear()} Mr Tech World. All rights reserved.
                </p>
            </div>
        </div>
    );
};

const SignIn = () => (
    <Suspense fallback={null}>
        <SignInContent />
    </Suspense>
);

export default SignIn;
