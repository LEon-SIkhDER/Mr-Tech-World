"use client";
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
    BadgeCheck,
    Calendar,
    Camera,
    Clock,
    Globe,
    KeyRound,
    Lock,
    Mail,
    Phone,
    ShieldCheck,
    Trash2,
    User,
    UserRound,
    X,
} from 'lucide-react';

const subscribe = () => () => {};

const ProfileModal = ({ isOpen, onClose }) => {
    const modalRef = useRef(null);
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    useEffect(() => {
        const dialog = modalRef.current;
        if (!dialog) return;

        if (isOpen && !dialog.open) {
            dialog.showModal();
        } else if (!isOpen && dialog.open) {
            dialog.close();
        }
    }, [isOpen]);

    if (!isClient) return null;

    return createPortal(
        <dialog
            ref={modalRef}
            onClose={() => onClose?.()}
            className="modal modal-middle backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px] p-4"
        >
            <div className="modal-box max-w-2xl w-full max-h-[90dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
                {/* ── Header ── */}
                <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <UserRound size={20} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                                Profile Settings
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Manage your personal account details, photo, and password.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onClose?.()}
                        aria-label="Close profile modal"
                        className="btn btn-sm btn-ghost btn-square text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* ── Scrollable Body ── */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                    {/* Avatar & Identity Card */}
                    <section
                        aria-labelledby="profile-avatar-heading"
                        className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70"
                    >
                        <div className="relative w-18 h-18 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-xl font-bold ring-4 ring-white dark:ring-slate-900 shadow-sm shrink-0">
                            <span aria-hidden="true">LS</span>
                            <label
                                htmlFor="profile-photo-upload"
                                title="Change profile photo"
                                aria-label="Change profile photo"
                                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                            >
                                <Camera size={13} aria-hidden="true" />
                                <input
                                    id="profile-photo-upload"
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="sr-only"
                                />
                            </label>
                        </div>

                        <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h4
                                    id="profile-avatar-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
                                >
                                    Leon Sikhder
                                </h4>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
                                    <ShieldCheck size={11} aria-hidden="true" />
                                    <span>Admin</span>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                                    <BadgeCheck size={11} aria-hidden="true" />
                                    <span>Verified</span>
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                leonsikhder@gmail.com
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-3">
                                <label
                                    htmlFor="profile-photo-upload"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                    <Camera size={13} aria-hidden="true" />
                                    <span>Upload Photo</span>
                                </label>
                                <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-colors cursor-pointer"
                                >
                                    <Trash2 size={13} aria-hidden="true" />
                                    <span>Remove</span>
                                </button>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                    JPG, PNG or WebP. Max 2 MB.
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* Personal Information */}
                    <section aria-labelledby="profile-personal-heading" className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                            <h4
                                id="profile-personal-heading"
                                className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                                Personal Information
                            </h4>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                <span className="text-rose-500">*</span> Required field
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-full-name"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Full Name <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <User
                                        size={15}
                                        aria-hidden="true"
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    />
                                    <input
                                        id="profile-full-name"
                                        type="text"
                                        autoComplete="name"
                                        defaultValue="Leon Sikhder"
                                        placeholder="Enter your full name"
                                        className="input input-sm h-10 w-full pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-phone"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Phone Number
                                </label>
                                <div className="relative">
                                    <Phone
                                        size={15}
                                        aria-hidden="true"
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    />
                                    <input
                                        id="profile-phone"
                                        type="tel"
                                        autoComplete="tel"
                                        placeholder="+880 1XXX-XXXXXX"
                                        className="input input-sm h-10 w-full pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all tabular-nums"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-email"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Email Address <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <Mail
                                        size={15}
                                        aria-hidden="true"
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    />
                                    <input
                                        id="profile-email"
                                        type="email"
                                        autoComplete="email"
                                        defaultValue="leonsikhder@gmail.com"
                                        placeholder="you@example.com"
                                        className="input input-sm h-10 w-full pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Used for sign-in and account recovery.
                                </p>
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-role"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Account Role
                                </label>
                                <div className="relative">
                                    <ShieldCheck
                                        size={15}
                                        aria-hidden="true"
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none"
                                    />
                                    <input
                                        id="profile-role"
                                        type="text"
                                        readOnly
                                        defaultValue="Admin"
                                        className="input input-sm h-10 w-full pl-9 pr-3 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 cursor-default focus:outline-none"
                                    />
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Managed by workspace administrators.
                                </p>
                            </div>

                            <div className="space-y-1.5 sm:col-span-2">
                                <label
                                    htmlFor="profile-bio"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Note / Bio
                                </label>
                                <textarea
                                    id="profile-bio"
                                    rows={2}
                                    placeholder="Short note about your role or shift schedule..."
                                    className="textarea w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all resize-none"
                                />
                            </div>
                        </div>
                    </section>

                    {/* Connected Sign-In Methods */}
                    <section aria-labelledby="profile-methods-heading" className="space-y-3">
                        <h4
                            id="profile-methods-heading"
                            className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-2"
                        >
                            Connected Sign-In Methods
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                                        <Globe size={15} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                            Google Account
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                            OAuth sign-in linked
                                        </p>
                                    </div>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 shrink-0">
                                    Connected
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 border border-slate-300/70 dark:border-slate-600 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                                        <KeyRound size={15} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                            Email &amp; Password
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                            Credential sign-in
                                        </p>
                                    </div>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70 shrink-0">
                                    Enabled
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* Change Password */}
                    <section aria-labelledby="profile-password-heading" className="space-y-4">
                        <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                            <h4
                                id="profile-password-heading"
                                className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                                Change Password
                            </h4>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                Leave blank if you do not want to update your password.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 sm:col-span-2">
                                <label
                                    htmlFor="profile-current-password"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Current Password
                                </label>
                                <div className="relative">
                                    <Lock
                                        size={15}
                                        aria-hidden="true"
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    />
                                    <input
                                        id="profile-current-password"
                                        type="password"
                                        autoComplete="current-password"
                                        placeholder="Enter current password"
                                        className="input input-sm h-10 w-full pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-new-password"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    New Password
                                </label>
                                <input
                                    id="profile-new-password"
                                    type="password"
                                    autoComplete="new-password"
                                    placeholder="Minimum 8 characters"
                                    className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="profile-confirm-password"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Confirm New Password
                                </label>
                                <input
                                    id="profile-confirm-password"
                                    type="password"
                                    autoComplete="new-password"
                                    placeholder="Re-enter new password"
                                    className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                />
                            </div>
                        </div>
                    </section>

                    {/* Account Activity Summary */}
                    <section
                        aria-label="Account summary"
                        className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1"
                    >
                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                            <Calendar size={15} aria-hidden="true" className="text-slate-400 shrink-0" />
                            <div className="min-w-0">
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Joined</p>
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                    24 Oct 2026
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                            <Clock size={15} aria-hidden="true" className="text-slate-400 shrink-0" />
                            <div className="min-w-0">
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Last Login</p>
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                    26 Dec 2026
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 ml-1" aria-hidden="true" />
                            <div className="min-w-0">
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Account Status</p>
                                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    Active
                                </p>
                            </div>
                        </div>
                    </section>
                </div>

                {/* ── Sticky Footer ── */}
                <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 shrink-0">
                    <button
                        type="button"
                        onClick={() => onClose?.()}
                        className="btn btn-sm h-9 px-4 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="btn btn-sm h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white border-none font-semibold shadow-sm cursor-pointer"
                    >
                        Save Changes
                    </button>
                </div>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="submit" aria-label="Close modal">close</button>
            </form>
        </dialog>,
        document.body
    );
};

export default ProfileModal;
