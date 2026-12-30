"use client";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, CreditCard, Layers, Receipt, Wallet, X } from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import InfoTooltip from "@/Components/InfoTooltip";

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

const getSaleDue = (sale) => {
    if (!sale) return 0;
    if (String(sale.orderStatus || "").toLowerCase() === "cancelled") return 0;
    return round2(Math.max(0, Number(sale.dueAmount) || 0));
};

const getInvoiceLabel = (sale) =>
    sale?.invoiceNo?.trim()
        ? sale.invoiceNo.trim()
        : `INV-${String(sale?._id || "").slice(-6).toUpperCase()}`;

const CollectRetailerDueModal = ({
    isOpen,
    onClose,
    sale = null,
    retailer = null,
    unpaidSales = null,
    onCollected,
}) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    const isRetailerMode = Boolean(!sale && retailer?._id);

    const { data: fetchedRetailerDetails, isLoading: isFetchingDetails } = useQuery({
        queryKey: ["retailer-details-for-collect-due", retailer?._id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(
                `/retailer/${encodeURIComponent(retailer._id)}/details`
            );
            return data;
        },
        enabled: Boolean(isOpen && isRetailerMode && !unpaidSales && retailer?._id),
    });

    const unpaidList = useMemo(() => {
        if (sale) return [];
        const rawList = Array.isArray(unpaidSales)
            ? unpaidSales
            : Array.isArray(fetchedRetailerDetails?.unpaidSales)
              ? fetchedRetailerDetails.unpaidSales
              : [];

        return rawList
            .filter((s) => getSaleDue(s) > 0)
            .sort((a, b) => {
                const ta = new Date(a.saleDate || a.createdAt || 0).getTime();
                const tb = new Date(b.saleDate || b.createdAt || 0).getTime();
                return ta - tb;
            });
    }, [sale, unpaidSales, fetchedRetailerDetails]);

    const hasMultipleUnpaid = isRetailerMode && unpaidList.length > 1;
    const [allocationMode, setAllocationMode] = useState("fifo"); // 'fifo' | 'specific'
    const [selectedSaleId, setSelectedSaleId] = useState(null);
    const [amountInput, setAmountInput] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState(() => {
        const initial = String(sale?.paymentMethod || "").trim();
        const match = PAYMENT_METHODS.find((m) => m.toLowerCase() === initial.toLowerCase());
        return match || "Cash";
    });
    const [note, setNote] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const activeSale = useMemo(() => {
        if (sale) return sale;
        if (unpaidList.length === 1) return unpaidList[0];
        if (hasMultipleUnpaid && allocationMode === "specific") {
            return (
                unpaidList.find((s) => String(s._id) === String(selectedSaleId)) ||
                unpaidList[0] ||
                null
            );
        }
        return null;
    }, [sale, unpaidList, hasMultipleUnpaid, allocationMode, selectedSaleId]);

    const isFifoSubmit = Boolean(isRetailerMode && hasMultipleUnpaid && allocationMode === "fifo");

    const retailerTotalDue = useMemo(() => {
        if (unpaidList.length > 0) {
            return round2(unpaidList.reduce((sum, s) => sum + getSaleDue(s), 0));
        }
        return round2(Math.max(0, Number(retailer?.totalDue) || 0));
    }, [unpaidList, retailer]);

    const maxCollectible = useMemo(() => {
        if (isFifoSubmit) return retailerTotalDue;
        if (activeSale) return getSaleDue(activeSale);
        return retailerTotalDue;
    }, [isFifoSubmit, retailerTotalDue, activeSale]);

    const resolvedAmountStr =
        amountInput !== null ? amountInput : maxCollectible > 0 ? String(maxCollectible) : "";
    const numericAmount = round2(Math.max(0, Number(resolvedAmountStr) || 0));
    const remainingAfterPayment = round2(Math.max(0, maxCollectible - numericAmount));
    const isFullPayment = numericAmount > 0 && remainingAfterPayment === 0;

    const fifoAllocations = useMemo(() => {
        if (!isFifoSubmit || numericAmount <= 0) return [];
        let rem = numericAmount;
        const rows = [];
        for (const s of unpaidList) {
            if (rem <= 0) break;
            const sDue = getSaleDue(s);
            const applied = round2(Math.min(rem, sDue));
            if (applied > 0) {
                rows.push({
                    saleId: s._id,
                    invoiceLabel: getInvoiceLabel(s),
                    itemsSummary: s.itemsSummary || `${s.totalCartItems || 1} item(s)`,
                    dueBefore: sDue,
                    applied,
                    remainingAfter: round2(Math.max(0, sDue - applied)),
                });
                rem = round2(Math.max(0, rem - applied));
            }
        }
        return rows;
    }, [isFifoSubmit, numericAmount, unpaidList]);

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

    if (!isClient || !isOpen || (!sale && !retailer)) return null;

    const retailerDisplayName =
        retailer?.name || sale?.customer?.name || "Retailer";

    const handleAmountChange = (e) => {
        const val = e.target.value;
        setErrorMsg("");

        if (val === "") {
            setAmountInput("");
            return;
        }

        const parsed = Number(val);
        if (Number.isNaN(parsed)) return;

        if (parsed < 0) {
            setAmountInput("0");
        } else if (maxCollectible > 0 && parsed > maxCollectible) {
            setAmountInput(String(maxCollectible));
            setErrorMsg(`Maximum collectible amount is ${fmt(maxCollectible)}.`);
        } else {
            setAmountInput(val);
        }
    };

    const handleModeSwitch = (nextMode) => {
        if (submitting || nextMode === allocationMode) return;
        setAllocationMode(nextMode);
        setAmountInput(null);
        setErrorMsg("");
    };

    const handleSpecificSaleChange = (e) => {
        setSelectedSaleId(e.target.value);
        setAmountInput(null);
        setErrorMsg("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (maxCollectible <= 0) {
            setErrorMsg("There is no remaining due balance to collect.");
            return;
        }
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            setErrorMsg("Please enter a valid payment amount greater than ৳0.");
            return;
        }
        if (numericAmount > maxCollectible) {
            setErrorMsg(`Payment amount cannot exceed remaining due (${fmt(maxCollectible)}).`);
            return;
        }

        setErrorMsg("");
        setSubmitting(true);

        try {
            let resData;
            if (isFifoSubmit) {
                const { data } = await axiosInstance.post(
                    `/retailer/${encodeURIComponent(retailer._id)}/collect-due`,
                    {
                        amount: numericAmount,
                        paymentMethod,
                        note: note.trim() || undefined,
                    }
                );
                resData = data;
            } else {
                const targetSale = activeSale;
                if (!targetSale?._id) {
                    throw new Error("No unpaid invoice selected.");
                }
                const { data } = await axiosInstance.patch(
                    `/sales/${encodeURIComponent(targetSale._id)}/collect-due`,
                    {
                        amount: numericAmount,
                        paymentMethod,
                        note: note.trim() || undefined,
                    }
                );
                resData = data;
            }

            if (resData?.success === false) {
                throw new Error(resData?.message || "Failed to collect due payment");
            }

            await onCollected?.(resData);
            onClose?.();
            toast.success(
                isFullPayment
                    ? `Retailer due collected in full (${fmt(numericAmount)})`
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

    const totalPayableSummary = activeSale
        ? round2(Math.max(0, Number(activeSale.totalPayable) || 0))
        : 0;
    const paidAmountSummary = activeSale
        ? round2(Math.max(0, Number(activeSale.paidAmount) || 0))
        : 0;
    const isLoadingRetailerData = isRetailerMode && !unpaidSales && isFetchingDetails;

    return createPortal(
        <dialog
            className="modal modal-open modal-middle z-50"
            aria-labelledby="collect-retailer-due-modal-title"
        >
            <div className="modal-box max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl text-left max-h-[92vh] overflow-y-auto">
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
                                id="collect-retailer-due-modal-title"
                                className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                            >
                                Collect Retailer Due
                            </h3>
                            {activeSale && (
                                <span className="badge badge-sm font-mono bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 font-bold">
                                    {getInvoiceLabel(activeSale)}
                                </span>
                            )}
                            {isFifoSubmit && (
                                <span className="badge badge-sm bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 font-semibold">
                                    {unpaidList.length} Unpaid Invoices
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Record a payment received from this retailer against their due balance.
                        </p>
                    </div>
                </div>

                {isLoadingRetailerData ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                        <span className="loading loading-spinner loading-md text-emerald-600" />
                        <span>Loading retailer unpaid invoices...</span>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Mode Switcher when retailer has multiple unpaid invoices */}
                        {hasMultipleUnpaid && (
                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                                <button
                                    type="button"
                                    onClick={() => handleModeSwitch("fifo")}
                                    disabled={submitting}
                                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                        allocationMode === "fifo"
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                                    }`}
                                >
                                    <Layers size={13} aria-hidden="true" />
                                    <span>Auto (Oldest First)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleModeSwitch("specific")}
                                    disabled={submitting}
                                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                        allocationMode === "specific"
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                                    }`}
                                >
                                    <Receipt size={13} aria-hidden="true" />
                                    <span>Specific Invoice</span>
                                </button>
                            </div>
                        )}

                        {/* Specific Invoice Picker */}
                        {hasMultipleUnpaid && allocationMode === "specific" && (
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="collect-retailer-invoice-select"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Select Retail Invoice
                                </label>
                                <select
                                    id="collect-retailer-invoice-select"
                                    value={activeSale?._id || ""}
                                    onChange={handleSpecificSaleChange}
                                    disabled={submitting}
                                    className="select select-sm h-10 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                >
                                    {unpaidList.map((s) => (
                                        <option key={s._id} value={s._id}>
                                            {getInvoiceLabel(s)} — Due {fmt(getSaleDue(s))}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Summary Card */}
                        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 rounded-xl p-3.5 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-slate-400">Retailer</span>
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                    {retailerDisplayName}
                                </span>
                            </div>
                            {activeSale ? (
                                <>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500 dark:text-slate-400">
                                            Invoice Total
                                        </span>
                                        <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                                            {fmt(totalPayableSummary)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500 dark:text-slate-400">
                                            Already Paid
                                        </span>
                                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                            {fmt(paidAmountSummary)}
                                        </span>
                                    </div>
                                </>
                            ) : (
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Allocation Method
                                    </span>
                                    <InfoTooltip text="FIFO (First-In, First-Out): Automatically settles the oldest unpaid invoices first before applying the remaining amount to newer invoices.">
                                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                                            Oldest Invoice First (FIFO)
                                        </span>
                                    </InfoTooltip>
                                </div>
                            )}

                            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
                                        Current Due
                                    </span>
                                    <span className="text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                        {fmt(maxCollectible)}
                                    </span>
                                </div>
                                <div className="text-right">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        After Collection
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

                        {/* Live FIFO Allocation Preview */}
                        {isFifoSubmit && fifoAllocations.length > 0 && (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/60 overflow-hidden">
                                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    FIFO Allocation Preview ({fifoAllocations.length}{" "}
                                    {fifoAllocations.length === 1 ? "invoice" : "invoices"})
                                </div>
                                <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                                    {fifoAllocations.map((row) => (
                                        <div
                                            key={row.saleId}
                                            className="px-3 py-2 flex items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                                    {row.invoiceLabel}
                                                </span>
                                                <span className="text-slate-400 mx-1">•</span>
                                                <span className="text-slate-600 dark:text-slate-400 truncate">
                                                    {row.itemsSummary}
                                                </span>
                                            </div>
                                            <div className="text-right shrink-0 font-mono tabular-nums">
                                                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                                    -{fmt(row.applied)}
                                                </span>
                                                <span className="block text-[10px] text-slate-400">
                                                    {row.remainingAfter === 0
                                                        ? "Cleared"
                                                        : `${fmt(row.remainingAfter)} left`}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Payment Method */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="collect-retailer-due-method"
                                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                                <CreditCard size={13} aria-hidden="true" className="text-slate-400" />
                                <span>Payment Method</span>
                            </label>
                            <select
                                id="collect-retailer-due-method"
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
                                    htmlFor="collect-retailer-due-amount"
                                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Collection Amount (৳) <span className="text-rose-500">*</span>
                                </label>
                                {maxCollectible > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setAmountInput(String(maxCollectible));
                                            setErrorMsg("");
                                        }}
                                        disabled={submitting}
                                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer tabular-nums"
                                    >
                                        Full Due ({fmt(maxCollectible)})
                                    </button>
                                )}
                            </div>
                            <input
                                id="collect-retailer-due-amount"
                                type="number"
                                min="0.01"
                                max={maxCollectible > 0 ? maxCollectible : undefined}
                                step="any"
                                required
                                autoFocus
                                disabled={submitting || maxCollectible <= 0}
                                value={resolvedAmountStr}
                                onChange={handleAmountChange}
                                placeholder={`Max ${fmt(maxCollectible)}`}
                                aria-invalid={Boolean(errorMsg)}
                                aria-describedby={
                                    errorMsg
                                        ? "collect-retailer-due-error"
                                        : "collect-retailer-due-helper"
                                }
                                className="input input-sm h-10 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none tabular-nums"
                            />
                            {errorMsg ? (
                                <p
                                    id="collect-retailer-due-error"
                                    role="alert"
                                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                >
                                    {errorMsg}
                                </p>
                            ) : (
                                <p
                                    id="collect-retailer-due-helper"
                                    className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums"
                                >
                                    Enter any amount up to {fmt(maxCollectible)}.
                                </p>
                            )}
                        </div>

                        {/* Optional Note */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="collect-retailer-due-note"
                                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                                Note / Reference{" "}
                                <span className="text-slate-400 font-normal">(optional)</span>
                            </label>
                            <input
                                id="collect-retailer-due-note"
                                type="text"
                                maxLength={300}
                                disabled={submitting}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="e.g. Received via bKash, cash slip..."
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
                                disabled={submitting || maxCollectible <= 0 || numericAmount <= 0}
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
                                        <span>Collect Due</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                )}
            </div>
            <div
                className="modal-backdrop bg-slate-900/50 backdrop-blur-[2px]"
                onClick={() => !submitting && onClose?.()}
            />
        </dialog>,
        document.body
    );
};

export default CollectRetailerDueModal;
