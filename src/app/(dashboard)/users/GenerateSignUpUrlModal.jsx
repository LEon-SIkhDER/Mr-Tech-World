"use client";
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, Copy, Link2, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import axiosInstance from '@/app/lib/axiosInstance';
import { useSession } from '@/app/lib/auth-client';

const subscribe = () => () => {};

const GenerateSignUpUrlModal = ({ isOpen, onClose, onTokenGenerated }) => {
    const modalRef = useRef(null);
    const copyTimeoutRef = useRef(null);
    const { data: session } = useSession();

    const [role, setRole] = useState('staff');
    const [isGenerating, setIsGenerating] = useState(false);
    const [token, setToken] = useState('');
    const [copied, setCopied] = useState(false);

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
        return () => {
            if (copyTimeoutRef.current) {
                clearTimeout(copyTimeoutRef.current);
            }
        };
    }, []);

    const handleClose = () => {
        if (copyTimeoutRef.current) {
            clearTimeout(copyTimeoutRef.current);
            copyTimeoutRef.current = null;
        }
        setRole('staff');
        setIsGenerating(false);
        setToken('');
        setCopied(false);
        onClose?.();
    };

    const handleGenerateAnother = () => {
        if (copyTimeoutRef.current) {
            clearTimeout(copyTimeoutRef.current);
            copyTimeoutRef.current = null;
        }
        setToken('');
        setCopied(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isGenerating) return;

        const email = session?.user?.email;
        if (!email) {
            toast.error("Unable to verify your account email.");
            return;
        }

        setIsGenerating(true);
        setToken('');
        setCopied(false);

        try {
            const { data } = await axiosInstance.get('/token/generate', {
                params: { email, role },
            });
            if (!data?.token) {
                throw new Error("No token returned from server");
            }
            setToken(data.token);
            onTokenGenerated?.();
        } catch (error) {
            toast.error(
                error?.response?.data?.message ||
                    error?.message ||
                    "Failed to generate token"
            );
        } finally {
            setIsGenerating(false);
        }
    };

    const baseUrl = (
        process.env.NEXT_PUBLIC_BASE_URL ||
        (typeof window !== 'undefined' ? window.location.origin : '')
    ).replace(/\/+$/, '');
    const signUpUrl = token ? `${baseUrl}/sign-up/${token}` : '';

    const handleCopy = async () => {
        if (!signUpUrl) return;
        try {
            await navigator.clipboard.writeText(signUpUrl);
            setCopied(true);
            toast.success("Sign up URL copied");
            if (copyTimeoutRef.current) {
                clearTimeout(copyTimeoutRef.current);
            }
            copyTimeoutRef.current = setTimeout(() => {
                setCopied(false);
            }, 2000);
        } catch {
            toast.error("Failed to copy URL");
        }
    };

    if (!isClient) return null

    return createPortal(
        <dialog ref={modalRef} onClose={handleClose} className="modal z-50">
            <div className="modal-box bg-base-100 border border-base-200 max-w-md text-left rounded-2xl p-6 shadow-2xl">
                <button
                    type="button"
                    aria-label="Close modal"
                    onClick={handleClose}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-base-content/60 hover:text-base-content"
                >
                    <X size={16} aria-hidden="true" />
                </button>

                {/* Header */}
                <div className="flex items-start gap-3 mb-5 pr-6">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Link2 size={18} aria-hidden="true" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-base-content leading-tight">
                            Generate Sign Up URL
                        </h3>
                        <p className="text-xs text-base-content/60 mt-1">
                            {token
                                ? 'Copy the generated invitation sign-up URL below.'
                                : 'Select a role to create an invitation sign-up link.'}
                        </p>
                    </div>
                </div>

                {/* Body */}
                {isGenerating ? (
                    <div className="space-y-4">
                        <div className="space-y-2 py-2">
                            <div className="skeleton h-3 w-28 rounded" />
                            <div className="skeleton h-11 w-full rounded-xl" />
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-base-200">
                            <button
                                type="button"
                                disabled
                                className="btn btn-ghost btn-sm rounded-xl"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled
                                className="btn btn-sm bg-blue-600 text-white border-none shadow-sm rounded-xl px-4 font-semibold inline-flex items-center gap-2 disabled:bg-blue-600/80 disabled:text-white"
                            >
                                <span className="loading loading-spinner loading-xs" aria-hidden="true" />
                                <span>Confirm</span>
                            </button>
                        </div>
                    </div>
                ) : token ? (
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-base-content/80 uppercase tracking-wide">
                                Generated Sign Up URL
                            </p>
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                                <code className="font-mono text-xs text-slate-800 break-all select-all">
                                    {signUpUrl}
                                </code>
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    className={`btn btn-xs h-8 px-3 rounded-lg border font-semibold shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                                        copied
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                >
                                    {copied ? (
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
                            </div>
                        </div>

                        <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                            <Clock size={15} className="shrink-0 text-amber-600" aria-hidden="true" />
                            <span>This URL will expire after 1 hour.</span>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-base-200">
                            <button
                                type="button"
                                onClick={handleGenerateAnother}
                                className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-semibold gap-1.5 cursor-pointer"
                            >
                                <Plus size={14} aria-hidden="true" />
                                <span>Generate Another</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleClose}
                                className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl px-4 font-semibold"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="form-control gap-1.5">
                            <label
                                htmlFor="signup-url-role"
                                className="text-xs font-semibold text-base-content/80 uppercase tracking-wide"
                            >
                                Role <span className="text-rose-500">*</span>
                            </label>
                            <select
                                id="signup-url-role"
                                name="role"
                                value={role}
                                onChange={(e) => setRole(e.target.value)}
                                className="select select-bordered w-full text-sm font-medium focus:border-blue-500 focus:outline-none"
                            >
                                <option value="staff">Staff</option>
                                <option value="admin">Admin</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                            <Clock size={15} className="shrink-0 text-amber-600" aria-hidden="true" />
                            <span>This URL will expire after 1 hour.</span>
                        </div>

                        {/* Actions */}
                        <div className="flex justify-end gap-2 pt-3 border-t border-base-200">
                            <button
                                type="button"
                                onClick={handleClose}
                                className="btn btn-ghost btn-sm rounded-xl"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm rounded-xl px-4 font-semibold"
                            >
                                Confirm
                            </button>
                        </div>
                    </form>
                )}
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="submit">close</button>
            </form>
        </dialog>,
        document.body
    );
};

export default GenerateSignUpUrlModal;
