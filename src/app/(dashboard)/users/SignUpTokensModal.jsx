"use client";
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { format } from 'date-fns';
import { Check, Clock, Copy, KeyRound, ShieldCheck, Trash2, UserCog, X } from 'lucide-react';
import toast from 'react-hot-toast';
import axiosInstance from '@/app/lib/axiosInstance';
import { useSession } from '@/app/lib/auth-client';

const subscribe = () => () => {};

const formatUsedAt = (val) => {
    if (!val) return '';
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return '';
        return format(dt, 'dd MMM yyyy, hh:mm a');
    } catch {
        return '';
    }
};

const getRemainingInfo = (item, nowMs) => {
    const rawStatus = String(item?.status || '').toLowerCase();
    if (rawStatus === 'revoked') {
        return {
            label: 'Revoked',
            badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
            isActive: false,
        };
    }
    if (item?.used || rawStatus === 'used') {
        return {
            label: 'Used',
            badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
            isActive: false,
        };
    }

    const expiresMs = item?.expiresAt ? new Date(item.expiresAt).getTime() : NaN;
    if (!Number.isNaN(expiresMs)) {
        const diffMs = expiresMs - nowMs;
        if (diffMs <= 0) {
            return {
                label: 'Expired',
                badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
                isActive: false,
            };
        }
        if (diffMs < 60000) {
            const secs = Math.min(59, Math.max(1, Math.ceil(diffMs / 1000)));
            return {
                label: `${secs} sec left`,
                badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
                isActive: true,
            };
        }
        const createdMs = item?.createdAt ? new Date(item.createdAt).getTime() : NaN;
        const totalMins = !Number.isNaN(createdMs)
            ? Math.round((expiresMs - createdMs) / 60000)
            : 60;
        const maxDisplayMins = Math.max(1, totalMins - 1);
        const mins = Math.min(maxDisplayMins, Math.max(1, Math.floor(diffMs / 60000)));
        return {
            label: `${mins} min left`,
            badgeClass:
                mins <= 10
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200',
            isActive: true,
        };
    }

    const isExpired = rawStatus === 'expired';
    return {
        label: isExpired ? 'Expired' : 'Active',
        badgeClass: isExpired
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        isActive: !isExpired,
    };
};

const SignUpTokensModal = ({ isOpen, onClose, tokens = [], onTokenDeleted }) => {
    const modalRef = useRef(null);
    const copyTimeoutRef = useRef(null);
    const { data: session } = useSession();
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [deletingMap, setDeletingMap] = useState({});
    const [copiedKey, setCopiedKey] = useState(null);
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

    useEffect(() => {
        if (!isOpen) return undefined;
        const immediate = setTimeout(() => {
            setNowMs(Date.now());
        }, 0);
        const interval = setInterval(() => {
            setNowMs(Date.now());
        }, 1000);
        return () => {
            clearTimeout(immediate);
            clearInterval(interval);
        };
    }, [isOpen, tokens]);

    useEffect(() => {
        return () => {
            if (copyTimeoutRef.current) {
                clearTimeout(copyTimeoutRef.current);
            }
        };
    }, []);

    const handleCopy = async (item) => {
        if (!item?.token) return;
        const key = item._id || item.token;
        try {
            const baseUrl = (
                process.env.NEXT_PUBLIC_BASE_URL ||
                (typeof window !== 'undefined' ? window.location.origin : '')
            ).replace(/\/+$/, '');
            const signUpUrl = `${baseUrl}/sign-up/${item.token}`;
            await navigator.clipboard.writeText(signUpUrl);
            setCopiedKey(key);
            toast.success("Sign up URL copied");
            if (copyTimeoutRef.current) {
                clearTimeout(copyTimeoutRef.current);
            }
            copyTimeoutRef.current = setTimeout(() => {
                setCopiedKey((curr) => (curr === key ? null : curr));
            }, 2000);
        } catch {
            toast.error("Failed to copy URL");
        }
    };

    const handleDelete = async (item) => {
        const key = item._id || item.token;
        if (!key || deletingMap[key]) return;

        setDeletingMap((prev) => ({ ...prev, [key]: true }));
        try {
            await axiosInstance.delete(`/token/delete/${encodeURIComponent(key)}`, {
                params: session?.user?.email ? { email: session.user.email } : undefined,
            });
            onTokenDeleted?.(key);
            toast.success("Token deleted");
        } catch (error) {
            toast.error(
                error?.response?.data?.message ||
                    error?.message ||
                    "Failed to delete token"
            );
        } finally {
            setDeletingMap((prev) => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
        }
    };

    if (!isClient) return null;

    return createPortal(
        <dialog ref={modalRef} onClose={onClose} className="modal z-50">
            <div className="modal-box bg-base-100 border border-base-200 max-w-2xl w-full p-0 rounded-2xl overflow-hidden flex flex-col max-h-[85vh] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 bg-slate-50/80 border-b border-slate-200 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                            <KeyRound size={18} aria-hidden="true" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-900">
                                    Sign Up Tokens
                                </h3>
                                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold bg-blue-600 text-white tabular-nums">
                                    {tokens.length}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Active and recent sign-up invitation tokens with remaining validity
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close sign up tokens modal"
                        className="btn btn-sm btn-circle btn-ghost text-slate-400 hover:text-slate-700"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto flex-1 bg-slate-50/40">
                    {tokens.length === 0 ? (
                        <div className="text-center py-10 text-xs text-slate-500">
                            No sign-up tokens found.
                        </div>
                    ) : (
                        <AnimatePresence initial={false}>
                            {tokens.map((item) => {
                                const rowKey = item._id || item.token;
                                const isDeleting = Boolean(deletingMap[rowKey]);
                                const isCopied = copiedKey === rowKey;
                                const roleKey = String(item.role || 'staff').toLowerCase();
                                const isAdmin = roleKey === 'admin';
                                const remaining = getRemainingInfo(item, nowMs);
                                const creatorLabel =
                                    item.creator?.name || item.creator?.email || 'Admin';
                                const isUsed = Boolean(
                                    item.used || String(item.status || '').toLowerCase() === 'used'
                                );
                                const usedByLabel =
                                    item.usedBy?.name || item.usedBy?.email || '';
                                const usedAtLabel = formatUsedAt(item.usedAt);

                                return (
                                    <motion.div
                                        key={rowKey}
                                        layout
                                        initial={{ opacity: 0, y: -6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, x: 24, height: 0, paddingBottom: 0, overflow: 'hidden' }}
                                        transition={{ duration: 0.22, ease: 'easeInOut' }}
                                        className="pb-2.5 last:pb-0"
                                    >
                                        <div
                                            className={`bg-white rounded-xl border border-slate-200 transition-all duration-150 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs ${
                                                isDeleting
                                                    ? 'opacity-50 pointer-events-none select-none'
                                                    : 'hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="min-w-0 space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <code className="font-mono text-xs font-bold text-slate-900 break-all select-all">
                                                        {item.token}
                                                    </code>
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                                                            isAdmin
                                                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                                : 'bg-sky-50 text-sky-700 border-sky-200'
                                                        }`}
                                                    >
                                                        {isAdmin ? (
                                                            <ShieldCheck size={11} aria-hidden="true" />
                                                        ) : (
                                                            <UserCog size={11} aria-hidden="true" />
                                                        )}
                                                        <span>{isAdmin ? 'Admin' : 'Staff'}</span>
                                                    </span>
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap tabular-nums ${remaining.badgeClass}`}
                                                    >
                                                        <Clock size={11} aria-hidden="true" />
                                                        <span>{remaining.label}</span>
                                                    </span>
                                                </div>

                                                <p className="text-[11px] text-slate-500">
                                                    Created by{' '}
                                                    <span className="font-semibold text-slate-700">
                                                        {creatorLabel}
                                                    </span>
                                                </p>
                                                {isUsed && (usedByLabel || usedAtLabel) && (
                                                    <p className="text-[11px] text-slate-500">
                                                        {usedByLabel ? (
                                                            <>
                                                                Used by{' '}
                                                                <span className="font-semibold text-slate-700">
                                                                    {usedByLabel}
                                                                </span>
                                                            </>
                                                        ) : (
                                                            'Used'
                                                        )}
                                                        {usedAtLabel ? ` • ${usedAtLabel}` : ''}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                                <button
                                                    type="button"
                                                    disabled={isDeleting || !remaining.isActive}
                                                    onClick={() => handleCopy(item)}
                                                    title={!remaining.isActive ? 'Token is no longer active' : 'Copy sign-up URL'}
                                                    aria-label={isCopied ? 'Sign-up URL copied' : 'Copy sign-up URL'}
                                                    className={`btn btn-xs h-8 min-w-[78px] px-2.5 rounded-lg border font-semibold gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-40 disabled:cursor-not-allowed ${
                                                        isCopied
                                                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                                                    }`}
                                                >
                                                    {isCopied ? (
                                                        <>
                                                            <Check size={13} aria-hidden="true" />
                                                            <span>Copied</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy size={13} aria-hidden="true" />
                                                            <span>Copy</span>
                                                        </>
                                                    )}
                                                </button>

                                                <button
                                                    type="button"
                                                    disabled={isDeleting}
                                                    onClick={() => handleDelete(item)}
                                                    aria-label={isDeleting ? 'Deleting token' : 'Delete token'}
                                                    className="btn btn-xs h-8 min-w-[76px] px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg font-semibold gap-1 shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-80 disabled:cursor-not-allowed"
                                                >
                                                    {isDeleting ? (
                                                        <span className="loading loading-spinner loading-xs" aria-hidden="true" />
                                                    ) : (
                                                        <>
                                                            <Trash2 size={13} aria-hidden="true" />
                                                            <span>Delete</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end px-5 py-3 bg-white border-t border-slate-200 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-semibold"
                    >
                        Close
                    </button>
                </div>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="submit">close</button>
            </form>
        </dialog>,
        document.body
    );
};

export default SignUpTokensModal;
