"use client";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
    AlertCircle,
    ArrowRight,
    Barcode,
    Building2,
    CheckCircle2,
    DollarSign,
    RefreshCw,
    RotateCcw,
    ShieldAlert,
    Smartphone,
    Truck,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";

const subscribe = () => () => {};

const SUPPLIER_SETTLEMENT_METHODS = [
    "Cash",
    "Supplier Credit",
    "Bank Transfer",
    "bKash",
    "Nagad",
    "Rocket",
];

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

export default function SettleSupplierReturnModal({
    isOpen,
    onClose,
    returnRecord = null,
    returnRecords = null,
    allowReplace = false,
    onSettled,
}) {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const queryClient = useQueryClient();

    const recordsList = useMemo(() => {
        if (Array.isArray(returnRecords) && returnRecords.length > 0) {
            return returnRecords.filter(
                (r) => r && (r.status === "sent_to_supplier" || r.status === "pending_supplier_return")
            );
        }
        if (returnRecord) return [returnRecord];
        return [];
    }, [returnRecord, returnRecords]);

    const [selectedIdx, setSelectedIdx] = useState(0);
    const activeRecord = recordsList[selectedIdx] || recordsList[0] || null;

    const pendingQty = useMemo(
        () => Math.max(1, Number(activeRecord?.pendingQuantity ?? activeRecord?.quantity) || 1),
        [activeRecord]
    );
    const unitCost = useMemo(
        () => Number(activeRecord?.unitPurchasePrice || activeRecord?.unitCostPrice) || 0,
        [activeRecord]
    );
    const defaultRefundTotal = useMemo(
        () => Math.round(unitCost * pendingQty * 100) / 100,
        [unitCost, pendingQty]
    );
    const sendingCost = useMemo(
        () => Math.round(Math.max(0, Number(activeRecord?.remainingSendingCost ?? activeRecord?.sendingCost) || 0)),
        [activeRecord]
    );
    const needsImei = Boolean(
        activeRecord?.hasImei ||
            (Array.isArray(activeRecord?.imeis) && activeRecord.imeis.length > 0)
    );

    const [resolutionType, setResolutionType] = useState(allowReplace ? "replace" : "refund"); // 'refund' | 'refused' | ('replace' if allowReplace)
    const [refundAmount, setRefundAmount] = useState(() => String(defaultRefundTotal));
    const [settlementMethod, setSettlementMethod] = useState("Cash");
    const [reason, setReason] = useState("");
    const [replacementImeis, setReplacementImeis] = useState(() =>
        Array.from({ length: pendingQty }, () => ({ imei1: "", imei2: "" }))
    );
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const handleSelectRecord = (idx) => {
        const nextRec = recordsList[idx];
        setSelectedIdx(idx);
        setErrorMsg("");
        if (nextRec) {
            const pQ = Math.max(1, Number(nextRec.pendingQuantity ?? nextRec.quantity) || 1);
            const uC = Number(nextRec.unitPurchasePrice || nextRec.unitCostPrice) || 0;
            setRefundAmount(String(Math.round(uC * pQ * 100) / 100));
            setReplacementImeis(Array.from({ length: pQ }, () => ({ imei1: "", imei2: "" })));
        }
    };

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape" && !submitting) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, submitting, onClose]);

    if (!isClient || !isOpen || !activeRecord) return null;

    const updateImeiSlot = (slotIdx, field, val) => {
        setErrorMsg("");
        setReplacementImeis((prev) => {
            const base =
                prev.length === pendingQty
                    ? [...prev]
                    : Array.from({ length: pendingQty }, (_, i) => prev[i] || { imei1: "", imei2: "" });
            base[slotIdx] = { ...base[slotIdx], [field]: val };
            return base;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setErrorMsg("");

        if (resolutionType === "replace" && needsImei) {
            const slots =
                replacementImeis.length === pendingQty
                    ? replacementImeis
                    : Array.from({ length: pendingQty }, (_, i) => replacementImeis[i] || { imei1: "", imei2: "" });

            for (let i = 0; i < slots.length; i++) {
                if (!String(slots[i].imei1 || "").trim()) {
                    setErrorMsg(`Please enter or scan new replacement IMEI 1 for unit #${i + 1}.`);
                    return;
                }
            }
        }

        if (resolutionType === "refund") {
            const parsed = Number(refundAmount);
            if (refundAmount === "" || !Number.isFinite(parsed) || parsed < 0) {
                setErrorMsg("Enter a valid supplier refund/credit amount.");
                return;
            }
        }

        setSubmitting(true);
        try {
            const targetId = activeRecord._id || activeRecord.returnNo;
            const payload = {
                resolutionType,
                reason: reason.trim() || undefined,
                ...(resolutionType === "replace" && needsImei
                    ? {
                          replacementImeis: replacementImeis
                              .slice(0, pendingQty)
                              .map((im) => ({
                                  imei1: String(im.imei1 || "").trim(),
                                  imei2: String(im.imei2 || "").trim(),
                              })),
                      }
                    : {}),
                ...(resolutionType === "refund"
                    ? {
                          refundAmount: Number(refundAmount) || 0,
                          settlementMethod,
                      }
                    : {}),
            };

            const { data } = await axiosInstance.post(
                `/returns/${encodeURIComponent(targetId)}/supplier-settle`,
                payload
            );

            if (data?.success === false) {
                throw new Error(data?.message || "Failed to settle supplier return");
            }

            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] }),
            ]);

            toast.success(data?.message || "Supplier return settled successfully");
            await onSettled?.(data);
            onClose?.();
        } catch (err) {
            setErrorMsg(
                err?.response?.data?.message ||
                    err?.message ||
                    "Failed to settle supplier return"
            );
        } finally {
            setSubmitting(false);
        }
    };

    const returnedImeis = Array.isArray(activeRecord.pendingImeis) && activeRecord.pendingImeis.length > 0
        ? activeRecord.pendingImeis
        : Array.isArray(activeRecord.imeis)
          ? activeRecord.imeis
          : [];

    const effectiveSlots =
        replacementImeis.length === pendingQty
            ? replacementImeis
            : Array.from({ length: pendingQty }, (_, i) => replacementImeis[i] || { imei1: "", imei2: "" });

    return createPortal(
        <dialog
            aria-modal="true"
            aria-labelledby="settle-supplier-return-title"
            className="modal modal-open modal-middle z-50"
        >
            <div className="modal-box max-w-xl w-full max-h-[92dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl text-left">
                {/* Header */}
                <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                            <RotateCcw size={19} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3
                                    id="settle-supplier-return-title"
                                    className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                                >
                                    {allowReplace ? "Settle Supplier Return" : "Settle Supplier Refund / Refused"}
                                </h3>
                                <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                    {activeRecord.returnNo}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {activeRecord.productName}
                                {activeRecord.variantTitle ? ` (${activeRecord.variantTitle})` : ""}
                                {" • "}Supplier: {activeRecord.supplierName || "Default Supplier"}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={submitting}
                        onClick={() => !submitting && onClose?.()}
                        aria-label="Close modal"
                        className="inline-flex items-center justify-center h-8 w-8 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                        {/* Record Switcher when multiple pending returns exist on this product */}
                        {recordsList.length > 1 && (
                            <div className="space-y-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                                    Select Pending Return Record ({recordsList.length} pending)
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {recordsList.map((rec, idx) => {
                                        const active = idx === selectedIdx;
                                        return (
                                            <button
                                                key={rec._id || rec.returnNo || idx}
                                                type="button"
                                                onClick={() => handleSelectRecord(idx)}
                                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                                    active
                                                        ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                                                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                                                }`}
                                            >
                                                {rec.returnNo} • {rec.variantTitle || "Standard"} (x
                                                {rec.pendingQuantity ?? rec.quantity})
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Item & Damage Summary Card */}
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                                    <Building2 size={14} className="text-blue-600" />
                                    <span>{activeRecord.supplierName || "Default Supplier"}</span>
                                </div>
                                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                    Qty: {pendingQty} • Prev Buy Cost: {fmt(unitCost)}/pc ({fmt(defaultRefundTotal)})
                                </span>
                            </div>

                            {returnedImeis.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span className="text-[11px] text-slate-500 font-medium">Damaged IMEI:</span>
                                    {returnedImeis.map((im, i) => {
                                        const im1 = typeof im === "object" ? im.imei1 : String(im);
                                        const im2 = typeof im === "object" ? im.imei2 : "";
                                        return (
                                            <span
                                                key={im1 || i}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[11px] font-semibold"
                                            >
                                                <Smartphone size={11} />
                                                {im1}
                                                {im2 ? ` / ${im2}` : ""}
                                            </span>
                                        );
                                    })}
                                </div>
                            ) : (
                                activeRecord.barcode && (
                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600 pt-0.5">
                                        <Barcode size={13} className="text-slate-400" />
                                        <span>Barcode:</span>
                                        <strong className="font-mono">{activeRecord.barcode}</strong>
                                    </div>
                                )
                            )}

                            {sendingCost > 0 && (
                                <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-2.5 py-1">
                                    <Truck size={12} className="text-amber-700 shrink-0" />
                                    <span>
                                        Sending Cost recorded: <strong className="font-mono">{fmt(sendingCost)}</strong>
                                        {activeRecord.supplierDispatch?.dispatchNo
                                            ? ` (${activeRecord.supplierDispatch.dispatchNo})`
                                            : ""}
                                        {" — "}deducted from profit on refund/refusal.
                                    </span>
                                </div>
                            )}

                            {activeRecord.reason && (
                                <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                                    {activeRecord.sourceType === "purchase_warranty" ? "Claim Reason" : "Customer Return Reason"}:{" "}
                                    <strong className="text-slate-700">{activeRecord.reason}</strong>
                                    {activeRecord.sourceType === "purchase_warranty"
                                        ? (activeRecord.purchaseInvoiceNo || activeRecord.invoiceNo
                                              ? ` (Purchase #${activeRecord.purchaseInvoiceNo || activeRecord.invoiceNo})`
                                              : "")
                                        : activeRecord.invoiceNo
                                          ? ` (Sale #${activeRecord.invoiceNo})`
                                          : ""}
                                </p>
                            )}
                        </div>

                        {/* Shortcut to Step 3 New Purchase when supplier gave a physical replacement product */}
                        {!allowReplace && activeRecord.productIdStr && (
                            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="text-indigo-900">
                                    <span className="font-bold">Received replacement product instead?</span>
                                    <span className="text-[11px] text-indigo-700 block">
                                        Take back physical replacements on the New Purchase page (Paid / locked price).
                                    </span>
                                </div>
                                <Link
                                    href={`/new-purchase?productId=${encodeURIComponent(activeRecord.productIdStr)}${
                                        activeRecord.supplierIdStr
                                            ? `&supplierId=${encodeURIComponent(activeRecord.supplierIdStr)}`
                                            : ""
                                    }`}
                                    onClick={() => onClose?.()}
                                    className="btn btn-xs h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1 shrink-0"
                                >
                                    <span>Take Back on Purchase</span>
                                    <ArrowRight size={12} />
                                </Link>
                            </div>
                        )}

                        {/* Resolution Type Selection */}
                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                                Supplier Settlement Type
                            </label>
                            <div className={`grid grid-cols-1 ${allowReplace ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-2.5`}>
                                {allowReplace && (
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => {
                                            setResolutionType("replace");
                                            setErrorMsg("");
                                        }}
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                            resolutionType === "replace"
                                                ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400 text-emerald-900"
                                                : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5 font-bold text-xs">
                                            <RefreshCw size={14} className="text-emerald-600 shrink-0" />
                                            <span>Replace Product</span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                            Supplier gave fresh unit (+{pendingQty} back to live stock)
                                        </p>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => {
                                        setResolutionType("refund");
                                        setErrorMsg("");
                                    }}
                                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                        resolutionType === "refund"
                                            ? "bg-blue-50 border-blue-400 ring-1 ring-blue-400 text-blue-900"
                                            : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                                    }`}
                                >
                                    <div className="flex items-center gap-1.5 font-bold text-xs">
                                        <DollarSign size={14} className="text-blue-600 shrink-0" />
                                        <span>Return / Refund</span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                        Supplier refunded cash or adjusted due
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => {
                                        setResolutionType("refused");
                                        setErrorMsg("");
                                    }}
                                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                        resolutionType === "refused"
                                            ? "bg-rose-50 border-rose-400 ring-1 ring-rose-400 text-rose-900"
                                            : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                                    }`}
                                >
                                    <div className="flex items-center gap-1.5 font-bold text-xs">
                                        <ShieldAlert size={14} className="text-rose-600 shrink-0" />
                                        <span>Supplier Refused</span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                        Rejected claim • mark as non-returnable loss
                                    </p>
                                </button>
                            </div>
                        </div>

                        {/* Conditional Section: New Replacement IMEIs from Supplier */}
                        {resolutionType === "replace" && needsImei && (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                                <div>
                                    <h4 className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                                        <Smartphone size={14} className="text-emerald-600" />
                                        Enter New Replacement IMEI(s) Received from Supplier
                                    </h4>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        These new healthy IMEIs will be added to sellable inventory at {fmt(unitCost)} cost basis.
                                    </p>
                                </div>

                                <div className="space-y-2.5">
                                    {effectiveSlots.map((slot, sIdx) => (
                                        <div key={sIdx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            <input
                                                type="text"
                                                required
                                                disabled={submitting}
                                                value={slot.imei1}
                                                onChange={(e) => updateImeiSlot(sIdx, "imei1", e.target.value)}
                                                placeholder={`Unit #${sIdx + 1} New IMEI 1 *`}
                                                className="input input-sm h-9 w-full bg-white border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                disabled={submitting}
                                                value={slot.imei2}
                                                onChange={(e) => updateImeiSlot(sIdx, "imei2", e.target.value)}
                                                placeholder={`Unit #${sIdx + 1} New IMEI 2 (optional)`}
                                                className="input input-sm h-9 w-full bg-white border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Conditional Section: Supplier Refund Amount & Method */}
                        {resolutionType === "refund" && (
                            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-slate-700 block">
                                        Supplier Refund / Credit (৳)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        disabled={submitting}
                                        value={refundAmount}
                                        onChange={(e) => setRefundAmount(e.target.value)}
                                        className="input input-sm h-9 w-full bg-white border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                                    />
                                    <p className="text-[11px] text-slate-500">
                                        Original purchase cost: {fmt(defaultRefundTotal)}
                                    </p>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-slate-700 block">
                                        Settlement Method
                                    </label>
                                    <select
                                        disabled={submitting}
                                        value={settlementMethod}
                                        onChange={(e) => setSettlementMethod(e.target.value)}
                                        className="select select-sm h-9 w-full bg-white border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        {SUPPLIER_SETTLEMENT_METHODS.map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        {/* Conditional Warning for Supplier Refused */}
                        {resolutionType === "refused" && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800 flex items-start gap-2.5">
                                <ShieldAlert size={16} className="text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold">Mark as Non-Returnable Damaged Loss</p>
                                    <p className="text-[11px] mt-0.5 text-rose-700">
                                        The unrecovered purchase cost ({fmt(defaultRefundTotal)}
                                        {sendingCost > 0 ? ` + ${fmt(sendingCost)} sending cost` : ""}) will be recorded as a loss in Net Profit and removed from active supplier claims.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Return Reason / Note Textarea */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Supplier Return Reason / Note
                            </label>
                            <textarea
                                rows={3}
                                disabled={submitting}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Write supplier return details, warranty claim reference, or replacement note..."
                                className="textarea w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:bg-white focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        {errorMsg && (
                            <p
                                role="alert"
                                className="flex items-center gap-1.5 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
                            >
                                <AlertCircle size={14} className="shrink-0" />
                                <span>{errorMsg}</span>
                            </p>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 shrink-0">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => onClose?.()}
                            className="btn btn-sm h-9 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className={`btn btn-sm h-9 px-5 rounded-xl text-white border-none font-semibold gap-1.5 cursor-pointer ${
                                resolutionType === "refused"
                                    ? "bg-rose-600 hover:bg-rose-700"
                                    : resolutionType === "refund"
                                      ? "bg-blue-600 hover:bg-blue-700"
                                      : "bg-emerald-600 hover:bg-emerald-700"
                            }`}
                        >
                            {submitting ? (
                                <>
                                    <span className="loading loading-spinner loading-xs" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={15} />
                                    <span>
                                        {resolutionType === "replace"
                                            ? "Confirm Supplier Replacement"
                                            : resolutionType === "refund"
                                              ? "Confirm Supplier Refund"
                                              : "Confirm Refused (Loss)"}
                                    </span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </dialog>,
        document.body
    );
}
