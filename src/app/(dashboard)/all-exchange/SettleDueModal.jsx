"use client";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { X, DollarSign, CheckCircle2, ArrowRightLeft } from "lucide-react";

const PAYMENT_METHODS = ["Cash", "bKash", "Nagad", "Card", "Bank Transfer", "Others"];

const SettleDueModal = ({ exchange, isOpen, onClose, onSettled }) => {
    const totalDue = Math.max(0, Number(exchange?.totalDue) || 0);
    const customerDue = Math.max(0, Number(exchange?.customerDue) || 0);
    const shopDue = Math.max(0, Number(exchange?.shopDue) || 0);
    const isCustomerOwing = customerDue > 0 || shopDue <= 0;

    const [submitting, setSubmitting] = useState(false);
    const [amount, setAmount] = useState(() => (totalDue > 0 ? String(totalDue) : ""));
    const [paymentMethod, setPaymentMethod] = useState(() =>
        PAYMENT_METHODS.includes(exchange?.cashPaymentMethod)
            ? exchange.cashPaymentMethod
            : "Cash"
    );

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !exchange) return null;

    const numericAmount = Math.max(0, Number(amount) || 0);
    const remainingAfterPayment = Math.round(Math.max(0, totalDue - numericAmount) * 100) / 100;
    const isFullSettlement = numericAmount > 0 && remainingAfterPayment === 0;

    const handleAmountChange = (e) => {
        const val = e.target.value;
        if (val === "") {
            setAmount("");
            return;
        }
        const parsed = Number(val);
        if (Number.isNaN(parsed)) return;
        if (parsed < 0) {
            setAmount("0");
        } else if (parsed > totalDue) {
            setAmount(String(totalDue));
        } else {
            setAmount(val);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (totalDue <= 0) {
            toast.error("This exchange has no remaining due balance.");
            return;
        }
        if (numericAmount <= 0) {
            toast.error("Please enter a valid payment amount greater than ৳0.");
            return;
        }
        if (numericAmount > totalDue) {
            toast.error(`Settlement amount cannot exceed due balance (৳${totalDue.toLocaleString()}).`);
            return;
        }

        const toastId = toast.loading("Recording due settlement...");
        setSubmitting(true);
        try {
            const { data } = await axios.patch(`http://localhost:5000/exchanges/${exchange._id}`, {
                settleDueAmount: numericAmount,
                settlePaymentMethod: paymentMethod
            });
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to settle due");
            }
            toast.success(
                isFullSettlement
                    ? "Exchange due fully settled!"
                    : `Settled ৳${numericAmount.toLocaleString()} successfully`,
                { id: toastId }
            );
            await onSettled?.();
            onClose?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to settle due", {
                id: toastId
            });
        } finally {
            setSubmitting(false);
        }
    };

    const modalContent = (
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-md bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl text-left">
                <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={18} />
                </button>

                {/* Header */}
                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                        <DollarSign size={20} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-900">Settle Due Payment</h3>
                            <span className="badge badge-sm font-mono bg-indigo-50 text-indigo-700 border-indigo-200 font-bold">
                                {exchange.exchangeNo || exchange.invoiceNo}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                            {isCustomerOwing
                                ? "Record payment received from customer."
                                : "Record payout paid by shop to customer."}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Exchange & Due Summary */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Customer</span>
                            <span className="font-semibold text-slate-800 truncate">
                                {exchange.customerName || exchange.customer?.name || "Walk-In Customer"}
                                {exchange.customer?.phone ? ` (${exchange.customer.phone})` : ""}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Device / Deal</span>
                            <span className="font-semibold text-slate-800 flex items-center gap-1 truncate">
                                <ArrowRightLeft size={12} className="text-indigo-500 shrink-0" />
                                <span className="truncate">{exchange.productName || "Trade-In Device"}</span>
                            </span>
                        </div>
                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                                    {isCustomerOwing ? "Customer Owes Shop" : "Shop Owes Customer"}
                                </span>
                                <span className="text-base font-extrabold font-mono text-rose-600">
                                    ৳{totalDue.toLocaleString()}
                                </span>
                            </div>
                            <div className="text-right">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                    After Payment
                                </span>
                                <span
                                    className={`text-sm font-bold font-mono ${
                                        remainingAfterPayment === 0 ? "text-emerald-600" : "text-amber-600"
                                    }`}
                                >
                                    {remainingAfterPayment === 0
                                        ? "Settled (৳0)"
                                        : `৳${remainingAfterPayment.toLocaleString()} Due`}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Payment Inputs */}
                    <div className="space-y-3">
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-[11px] font-semibold text-slate-700">
                                    Payment Amount (৳) <span className="text-rose-500">*</span>
                                </label>
                                {totalDue > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setAmount(String(totalDue))}
                                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                    >
                                        Full Due (৳{totalDue.toLocaleString()})
                                    </button>
                                )}
                            </div>
                            <input
                                type="number"
                                min="0.01"
                                max={totalDue}
                                step="any"
                                required
                                autoFocus
                                value={amount}
                                onChange={handleAmountChange}
                                placeholder={`Max ৳${totalDue}`}
                                className="input input-sm h-10 w-full bg-white border-rose-300 rounded-xl text-sm font-bold font-mono text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                Payment Method
                            </label>
                            <select
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value)}
                                className="select select-sm h-10 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            >
                                {PAYMENT_METHODS.map((method) => (
                                    <option key={method} value={method}>
                                        {method}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-xl px-4 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || totalDue <= 0 || numericAmount <= 0}
                            className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white border-none rounded-xl px-5 gap-1.5 cursor-pointer"
                        >
                            {submitting ? (
                                <>
                                    <span className="loading loading-spinner loading-xs" />
                                    <span>Settling...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={15} />
                                    <span>Confirm Settlement</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
            <div className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
        </dialog>
    );

    return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
};

export default SettleDueModal;
