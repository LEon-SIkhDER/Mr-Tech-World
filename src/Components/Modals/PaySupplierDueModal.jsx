"use client";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, CreditCard, Layers, Receipt, Wallet, X } from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import { useSession } from "@/app/lib/auth-client";
import InfoTooltip from "@/Components/InfoTooltip";

const subscribe = () => () => {};

const PAYMENT_METHODS = [
    "Cash",
    "Bank Transfer",
    "bKash",
    "Nagad",
    "Rocket",
    "Cheque",
    "Card",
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

const getPurchaseDue = (pur) => {
    if (!pur) return 0;
    if (pur.isExchange === true || pur.purchaseType === "exchange") return 0;
    if (pur.dueAmount !== undefined && pur.dueAmount !== null) {
        return round2(Math.max(0, Number(pur.dueAmount) || 0));
    }
    const cost = round2(Math.max(0, Number(pur.totalCost) || 0));
    const paid = round2(Math.max(0, Number(pur.paidAmount) || 0));
    const refund = round2(Math.max(0, Number(pur.refundAmount) || 0));
    const cashRefunded = round2(Math.max(0, Number(pur.cashRefunded) || 0));
    return round2(Math.max(0, Math.max(0, cost - refund) - Math.max(0, paid - cashRefunded)));
};

const getInvoiceLabel = (pur) =>
    pur?.invoiceNo?.trim()
        ? `#${pur.invoiceNo.trim()}`
        : `PO-${String(pur?._id || "").slice(-6).toUpperCase()}`;

const PaySupplierDueModal = ({
    isOpen,
    onClose,
    purchase = null,
    supplier = null,
    unpaidPurchases = null,
    onPaid,
}) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const { data: session } = useSession();

    const isSupplierMode = Boolean(!purchase && supplier?._id);

    const { data: fetchedSupplierDetails, isLoading: isFetchingDetails } = useQuery({
        queryKey: ["supplier-details-for-pay-due", supplier?._id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(
                `/supplier/${encodeURIComponent(supplier._id)}/details`
            );
            return data;
        },
        enabled: Boolean(isOpen && isSupplierMode && !unpaidPurchases && supplier?._id),
    });

    const unpaidList = useMemo(() => {
        if (purchase) return [];
        const rawList = Array.isArray(unpaidPurchases)
            ? unpaidPurchases
            : Array.isArray(fetchedSupplierDetails?.purchases)
              ? fetchedSupplierDetails.purchases
              : [];

        return rawList
            .filter((p) => getPurchaseDue(p) > 0)
            .sort((a, b) => {
                const ta = new Date(a.purchaseDate || a.createdAt || 0).getTime();
                const tb = new Date(b.purchaseDate || b.createdAt || 0).getTime();
                return ta - tb;
            });
    }, [purchase, unpaidPurchases, fetchedSupplierDetails]);

    const hasMultipleUnpaid = isSupplierMode && unpaidList.length > 1;
    const [allocationMode, setAllocationMode] = useState("fifo"); // 'fifo' | 'specific'
    const [selectedPurchaseId, setSelectedPurchaseId] = useState(null);
    const [amountInput, setAmountInput] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState(() => {
        const initial = String(purchase?.paymentMethod || "").trim();
        const match = PAYMENT_METHODS.find((m) => m.toLowerCase() === initial.toLowerCase());
        return match || "Cash";
    });
    const [note, setNote] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const activePurchase = useMemo(() => {
        if (purchase) return purchase;
        if (unpaidList.length === 1) return unpaidList[0];
        if (hasMultipleUnpaid && allocationMode === "specific") {
            return (
                unpaidList.find((p) => String(p._id) === String(selectedPurchaseId)) ||
                unpaidList[0] ||
                null
            );
        }
        return null;
    }, [purchase, unpaidList, hasMultipleUnpaid, allocationMode, selectedPurchaseId]);

    const isFifoSubmit = Boolean(isSupplierMode && hasMultipleUnpaid && allocationMode === "fifo");

    const supplierTotalDue = useMemo(() => {
        if (unpaidList.length > 0) {
            return round2(unpaidList.reduce((sum, p) => sum + getPurchaseDue(p), 0));
        }
        return round2(Math.max(0, Number(supplier?.totalDue) || 0));
    }, [unpaidList, supplier]);

    const maxPayable = useMemo(() => {
        if (isFifoSubmit) return supplierTotalDue;
        if (activePurchase) return getPurchaseDue(activePurchase);
        return supplierTotalDue;
    }, [isFifoSubmit, supplierTotalDue, activePurchase]);

    const resolvedAmountStr =
        amountInput !== null ? amountInput : maxPayable > 0 ? String(maxPayable) : "";
    const numericAmount = round2(Math.max(0, Number(resolvedAmountStr) || 0));
    const remainingAfterPayment = round2(Math.max(0, maxPayable - numericAmount));
    const isFullPayment = numericAmount > 0 && remainingAfterPayment === 0;

    const fifoAllocations = useMemo(() => {
        if (!isFifoSubmit || numericAmount <= 0) return [];
        let rem = numericAmount;
        const rows = [];
        for (const pur of unpaidList) {
            if (rem <= 0) break;
            const purDue = getPurchaseDue(pur);
            const applied = round2(Math.min(rem, purDue));
            if (applied > 0) {
                rows.push({
                    purchaseId: pur._id,
                    invoiceLabel: getInvoiceLabel(pur),
                    productName: pur.productName || "Product",
                    dueBefore: purDue,
                    applied,
                    remainingAfter: round2(Math.max(0, purDue - applied)),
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

    if (!isClient || !isOpen || (!purchase && !supplier)) return null;

    const supplierDisplayName =
        supplier?.name ||
        purchase?.supplierName ||
        purchase?.supplier?.name ||
        "Wholesale Vendor";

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
        } else if (maxPayable > 0 && parsed > maxPayable) {
            setAmountInput(String(maxPayable));
            setErrorMsg(`Maximum payable amount is ${fmt(maxPayable)}.`);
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

    const handleSpecificPurchaseChange = (e) => {
        setSelectedPurchaseId(e.target.value);
        setAmountInput(null);
        setErrorMsg("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (maxPayable <= 0) {
            setErrorMsg("There is no remaining due balance to pay.");
            return;
        }
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            setErrorMsg("Please enter a valid payment amount greater than ৳0.");
            return;
        }
        if (numericAmount > maxPayable) {
            setErrorMsg(`Payment amount cannot exceed remaining due (${fmt(maxPayable)}).`);
            return;
        }

        setErrorMsg("");
        setSubmitting(true);

        const paidBy = session?.user
            ? {
                  id: session.user.id || null,
                  name: session.user.name || session.user.email || "Admin",
                  email: session.user.email || "",
              }
            : undefined;

        try {
            let resData;
            if (isFifoSubmit) {
                const { data } = await axiosInstance.post(
                    `/supplier/${encodeURIComponent(supplier._id)}/pay-due`,
                    {
                        amount: numericAmount,
                        paymentMethod,
                        note: note.trim() || undefined,
                        paidBy,
                    }
                );
                resData = data;
            } else {
                const targetPurchase = activePurchase;
                if (!targetPurchase?._id) {
                    throw new Error("No unpaid purchase invoice selected.");
                }
                const { data } = await axiosInstance.patch(
                    `/purchases/${encodeURIComponent(targetPurchase._id)}/pay-due`,
                    {
                        amount: numericAmount,
                        paymentMethod,
                        note: note.trim() || undefined,
                        paidBy,
                    }
                );
                resData = data;
            }

            if (resData?.success === false) {
                throw new Error(resData?.message || "Failed to record supplier due payment");
            }

            const voucherTag = resData?.voucher?.voucherNo
                ? ` • Voucher ${resData.voucher.voucherNo}`
                : "";
            await onPaid?.(resData);
            onClose?.();
            toast.success(
                isFullPayment
                    ? `Supplier due settled in full (${fmt(numericAmount)})${voucherTag}`
                    : `Paid ${fmt(numericAmount)} via ${paymentMethod}${voucherTag}`
            );
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                err?.message ||
                "Failed to record supplier due payment";
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    const totalCostSummary = activePurchase
        ? round2(Math.max(0, Number(activePurchase.totalCost) || 0))
        : 0;
    const paidAmountSummary = activePurchase
        ? round2(Math.max(0, Number(activePurchase.paidAmount) || 0))
        : 0;
    const isLoadingSupplierData = isSupplierMode && !unpaidPurchases && isFetchingDetails;

    return createPortal(
        <dialog
            className="modal modal-open modal-middle z-50"
            aria-labelledby="pay-supplier-due-modal-title"
        >
            <div className="modal-box max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl text-left max-h-[92vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={() => !submitting && onClose?.()}
                    disabled={submitting}
                    aria-label="Close pay supplier due modal"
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
                                id="pay-supplier-due-modal-title"
                                className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                            >
                                Pay Supplier Due
                            </h3>
                            {activePurchase && (
                                <span className="badge badge-sm font-mono bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 font-bold">
                                    {getInvoiceLabel(activePurchase)}
                                </span>
                            )}
                            {isFifoSubmit && (
                                <span className="badge badge-sm bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 font-semibold">
                                    {unpaidList.length} Unpaid Invoices
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Record a payment made to settle supplier balance.
                        </p>
                    </div>
                </div>

                {isLoadingSupplierData ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                        <span className="loading loading-spinner loading-md text-emerald-600" />
                        <span>Loading supplier unpaid invoices...</span>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Mode Switcher when supplier has multiple unpaid invoices */}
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
                                    htmlFor="pay-due-invoice-select"
                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Select Purchase Invoice
                                </label>
                                <select
                                    id="pay-due-invoice-select"
                                    value={activePurchase?._id || ""}
                                    onChange={handleSpecificPurchaseChange}
                                    disabled={submitting}
                                    className="select select-sm h-10 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                >
                                    {unpaidList.map((pur) => (
                                        <option key={pur._id} value={pur._id}>
                                            {getInvoiceLabel(pur)} • {pur.productName || "Product"} — Due{" "}
                                            {fmt(getPurchaseDue(pur))}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Summary Card */}
                        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 rounded-xl p-3.5 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-slate-400">Supplier</span>
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                    {supplierDisplayName}
                                </span>
                            </div>
                            {activePurchase ? (
                                <>
                                    {activePurchase.productName && (
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Product
                                            </span>
                                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                {activePurchase.productName}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500 dark:text-slate-400">
                                            Total Cost
                                        </span>
                                        <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                                            {fmt(totalCostSummary)}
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
                                    <InfoTooltip text="FIFO (First-In, First-Out): Automatically pays off the oldest unpaid purchase invoices first before moving to newer ones.">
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
                                        {fmt(maxPayable)}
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
                                            key={row.purchaseId}
                                            className="px-3 py-2 flex items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                                    {row.invoiceLabel}
                                                </span>
                                                <span className="text-slate-400 mx-1">•</span>
                                                <span className="text-slate-600 dark:text-slate-400 truncate">
                                                    {row.productName}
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
                                htmlFor="pay-supplier-due-method"
                                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                                <CreditCard size={13} aria-hidden="true" className="text-slate-400" />
                                <span>Payment Method</span>
                            </label>
                            <select
                                id="pay-supplier-due-method"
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
                                    htmlFor="pay-supplier-due-amount"
                                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                                >
                                    Payment Amount (৳) <span className="text-rose-500">*</span>
                                </label>
                                {maxPayable > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setAmountInput(String(maxPayable));
                                            setErrorMsg("");
                                        }}
                                        disabled={submitting}
                                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer tabular-nums"
                                    >
                                        Full Due ({fmt(maxPayable)})
                                    </button>
                                )}
                            </div>
                            <input
                                id="pay-supplier-due-amount"
                                type="number"
                                min="0.01"
                                max={maxPayable > 0 ? maxPayable : undefined}
                                step="any"
                                required
                                autoFocus
                                disabled={submitting || maxPayable <= 0}
                                value={resolvedAmountStr}
                                onChange={handleAmountChange}
                                placeholder={`Max ${fmt(maxPayable)}`}
                                aria-invalid={Boolean(errorMsg)}
                                aria-describedby={
                                    errorMsg ? "pay-supplier-due-error" : "pay-supplier-due-helper"
                                }
                                className="input input-sm h-10 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none tabular-nums"
                            />
                            {errorMsg ? (
                                <p
                                    id="pay-supplier-due-error"
                                    role="alert"
                                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                >
                                    {errorMsg}
                                </p>
                            ) : (
                                <p
                                    id="pay-supplier-due-helper"
                                    className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums"
                                >
                                    Enter any amount up to {fmt(maxPayable)}.
                                </p>
                            )}
                        </div>

                        {/* Optional Note */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="pay-supplier-due-note"
                                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                                Note / Reference{" "}
                                <span className="text-slate-400 font-normal">(optional)</span>
                            </label>
                            <input
                                id="pay-supplier-due-note"
                                type="text"
                                maxLength={300}
                                disabled={submitting}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="e.g. Bank transfer ref, cheque #, or cash receipt..."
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
                                disabled={submitting || maxPayable <= 0 || numericAmount <= 0}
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
                                        <span>Confirm Payment</span>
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

export default PaySupplierDueModal;
