"use client";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { CheckCircle2, CreditCard, Wallet, X } from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";

const subscribe = () => () => {};

const PAYMENT_METHODS = [
    "Cash",
    "bKash",
    "Nagad",
    "Card",
    "Rocket",
    "Bank Transfer",
    "Others",
];

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const CollectDueModal = ({ sale, isOpen, onClose, onCollected }) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    const dueAmount = round2(Math.max(0, Number(sale?.dueAmount) || 0));
    const totalPayable = round2(Math.max(0, Number(sale?.totalPayable) || 0));
    const paidAmount = round2(Math.max(0, Number(sale?.paidAmount) || 0));

    const [amount, setAmount] = useState(() => (dueAmount > 0 ? String(dueAmount) : ""));
    const [paymentMethod, setPaymentMethod] = useState(() => {
        const initial = String(sale?.paymentMethod || "").trim();
        const match = PAYMENT_METHODS.find((m) => m.toLowerCase() === initial.toLowerCase());
        return match || "Cash";
    });
    const [note, setNote] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, submitting, onClose]);

    if (!isClient || !isOpen || !sale) return null;

    const numericAmount = round2(Math.max(0, Number(amount) || 0));
    const remainingAfterPayment = round2(Math.max(0, dueAmount - numericAmount));
    const isFullPayment = numericAmount > 0 && remainingAfterPayment === 0;

    const handleAmountChange = (e) => {
        const val = e.target.value;
        setErrorMsg("");

        if (val === "") {
            setAmount("");
            return;
        }

        const parsed = Number(val);
        if (Number.isNaN(parsed)) return;

        if (parsed < 0) {
            setAmount("0");
        } else if (parsed > dueAmount) {
            setAmount(String(dueAmount));
            setErrorMsg(`Maximum payable amount is ${fmt(dueAmount)}.`);
        } else {
            setAmount(val);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (dueAmount <= 0) {
            setErrorMsg("This sale has no remaining due balance.");
            return;
        }
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            setErrorMsg("Please enter a valid payment amount greater than ৳0.");
            return;
        }
        if (numericAmount > dueAmount) {
            setErrorMsg(`Payment amount cannot exceed remaining due (${fmt(dueAmount)}).`);
            return;
        }

        setErrorMsg("");
        setSubmitting(true);

        try {
            const { data } = await axiosInstance.patch(
                `/sales/${encodeURIComponent(sale._id)}/collect-due`,
                {
                    amount: numericAmount,
                    paymentMethod,
                    note: note.trim() || undefined,
                }
            );

            if (data?.success === false) {
                throw new Error(data?.message || "Failed to collect due payment");
            }

            await onCollected?.(data);
            onClose?.();
            toast.success(
                isFullPayment
                    ? `Due payment collected in full (${fmt(numericAmount)})`
                    : `Collected ${fmt(numericAmount)} via ${paymentMethod}`
            );
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                err?.message ||
                "Failed to collect due payment";
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <dialog
            className="modal modal-open modal-middle z-50 p-4"
            aria-labelledby="collect-due-modal-title"
        >
            <div className="modal-box max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl text-left">
                <button
                    type="button"
                    onClick={() => !submitting && onClose?.()}
                    disabled={submitting}
                    aria-label="Close collect due modal"
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer"
                >
                    <X size={18} aria-hidden="true" />
                </button>

                {/* Header */}
                <div className="flex items-start gap-3 mb-5 pr-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Wallet size={19} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3
                                id="collect-due-modal-title"
                                className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                            >
                                Collect Due Payment
                            </h3>
                            {sale.invoiceNo && (
                                <span className="badge badge-sm font-mono bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 font-bold">
                                    {sale.invoiceNo}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Record a payment received against this invoice.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Invoice Summary */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 rounded-xl p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Customer</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {sale.customer?.name || "Walk-In Customer"}
                                {sale.customer?.phone ? ` (${sale.customer.phone})` : ""}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Total Payable</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                                {fmt(totalPayable)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Paid</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {fmt(paidAmount)}
                            </span>
                        </div>
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
                                    Current Due
                                </span>
                                <span className="text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                    {fmt(dueAmount)}
                                </span>
                            </div>
                            <div className="text-right">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                    After Payment
                                </span>
                                <span
                                    className={`text-sm font-bold tabular-nums ${
                                        remainingAfterPayment === 0
                                            ? "text-emerald-600 dark:text-emerald-400"
                                            : "text-amber-600 dark:text-amber-400"
                                    }`}
                                >
                                    {remainingAfterPayment === 0
                                        ? "Settled (৳0)"
                                        : `${fmt(remainingAfterPayment)} Due`}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Payment Method */}
                    <div className="space-y-1.5">
                        <label
                            htmlFor="collect-due-method"
                            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                            <CreditCard size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Payment Method</span>
                        </label>
                        <select
                            id="collect-due-method"
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            disabled={submitting}
                            className="select select-sm h-10 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                        >
                            {PAYMENT_METHODS.map((method) => (
                                <option key={method} value={method}>
                                    {method}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Payment Amount */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <label
                                htmlFor="collect-due-amount"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                                Payment Amount (৳) <span className="text-rose-500">*</span>
                            </label>
                            {dueAmount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAmount(String(dueAmount));
                                        setErrorMsg("");
                                    }}
                                    disabled={submitting}
                                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer tabular-nums"
                                >
                                    Full Due ({fmt(dueAmount)})
                                </button>
                            )}
                        </div>
                        <input
                            id="collect-due-amount"
                            type="number"
                            min="0.01"
                            max={dueAmount}
                            step="any"
                            required
                            autoFocus
                            disabled={submitting || dueAmount <= 0}
                            value={amount}
                            onChange={handleAmountChange}
                            placeholder={`Max ${fmt(dueAmount)}`}
                            aria-invalid={Boolean(errorMsg)}
                            aria-describedby={errorMsg ? "collect-due-error" : "collect-due-helper"}
                            className="input input-sm h-10 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none tabular-nums"
                        />
                        {errorMsg ? (
                            <p
                                id="collect-due-error"
                                role="alert"
                                className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                            >
                                {errorMsg}
                            </p>
                        ) : (
                            <p
                                id="collect-due-helper"
                                className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums"
                            >
                                Enter any amount up to {fmt(dueAmount)}.
                            </p>
                        )}
                    </div>

                    {/* Optional Note */}
                    <div className="space-y-1.5">
                        <label
                            htmlFor="collect-due-note"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                            Note <span className="text-slate-400 font-normal">(optional)</span>
                        </label>
                        <input
                            id="collect-due-note"
                            type="text"
                            disabled={submitting}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="e.g. Received via bKash reference..."
                            className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <button
                            type="button"
                            onClick={() => onClose?.()}
                            disabled={submitting}
                            className="btn btn-sm h-9 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-none font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || dueAmount <= 0 || numericAmount <= 0}
                            className="btn btn-sm h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400/60 text-white border-none font-semibold gap-1.5 cursor-pointer"
                        >
                            {submitting ? (
                                <>
                                    <span className="loading loading-spinner loading-xs" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={15} aria-hidden="true" />
                                    <span>Collect Payment</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
            <div
                className="modal-backdrop bg-slate-900/50 backdrop-blur-[2px]"
                onClick={() => !submitting && onClose?.()}
            />
        </dialog>,
        document.body
    );
};

export default CollectDueModal;
