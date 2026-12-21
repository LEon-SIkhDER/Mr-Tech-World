"use client";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { X, FileText, DollarSign, Truck, SlidersHorizontal } from "lucide-react";

const CONDITIONS = [
    { value: "new", label: "New" },
    { value: "refurbished", label: "Refurbished" },
    { value: "used", label: "Used" }
];

const PAYMENT_METHODS = ["Cash", "Bank Transfer", "bKash", "Nagad", "Rocket", "Cheque"];

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const normalizeDateInput = (val) => {
    if (!val) return "";
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
    }
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return "";
        return dt.toLocaleDateString("en-CA");
    } catch {
        return "";
    }
};

const EditPurchaseModal = ({ purchase, isOpen, onClose, onUpdated }) => {
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState(() => ({
        invoiceNo: purchase?.invoiceNo || "",
        purchaseDate: normalizeDateInput(purchase?.purchaseDate || purchase?.createdAt),
        condition: purchase?.condition || "new",
        warranty: purchase?.warranty ?? 0,
        shippingCost: purchase?.shippingCost ?? 0,
        extraCost: purchase?.extraCost ?? 0,
        includeShippingInTotal: Boolean(purchase?.includeShippingInTotal),
        includeExtraInTotal: Boolean(purchase?.includeExtraInTotal),
        notes: purchase?.notes || "",
        addPaymentAmount: "",
        addPaymentMethod: PAYMENT_METHODS.includes(purchase?.paymentMethod)
            ? purchase.paymentMethod
            : "Cash",
        addPaymentNote: ""
    }));

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !purchase) return null;

    const subtotal = roundMoney(Number(purchase.subtotal) || 0);
    const existingPaid = roundMoney(Number(purchase.paidAmount) || 0);
    const numericShipping = Math.max(0, Number(formData.shippingCost) || 0);
    const numericExtra = Math.max(0, Number(formData.extraCost) || 0);
    const nextTotalCost = roundMoney(
        subtotal +
        (formData.includeShippingInTotal ? numericShipping : 0) +
        (formData.includeExtraInTotal ? numericExtra : 0)
    );
    const existingRefund = roundMoney(Number(purchase.refundAmount) || 0);
    const existingCashRefunded = roundMoney(Number(purchase.cashRefunded) || 0);
    const remainingDue = roundMoney(
        Math.max(
            0,
            Math.max(0, nextTotalCost - existingRefund) -
                Math.max(0, existingPaid - existingCashRefunded)
        )
    );
    const numericAddPay = Math.max(0, Number(formData.addPaymentAmount) || 0);
    const remainingAfterPay = roundMoney(Math.max(0, remainingDue - numericAddPay));

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        if (type === "checkbox") {
            setFormData((prev) => ({ ...prev, [name]: checked }));
            return;
        }

        if (name === "addPaymentAmount") {
            if (value === "") {
                setFormData((prev) => ({ ...prev, addPaymentAmount: "" }));
                return;
            }
            const parsed = Number(value);
            if (Number.isNaN(parsed)) return;
            const nextVal = parsed < 0 ? "0" : (parsed > remainingDue ? String(remainingDue) : value);
            setFormData((prev) => ({ ...prev, addPaymentAmount: nextVal }));
            return;
        }

        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (nextTotalCost < existingPaid) {
            toast.error(
                `Total cost (৳${nextTotalCost.toLocaleString()}) cannot be less than already paid (৳${existingPaid.toLocaleString()}). Use Advanced Edit to adjust payment entries.`
            );
            return;
        }

        const addPayAmt = roundMoney(Math.max(0, Number(formData.addPaymentAmount) || 0));
        if (addPayAmt > remainingDue) {
            toast.error(`Payment amount cannot exceed remaining due (৳${remainingDue.toLocaleString()}).`);
            return;
        }

        const payload = {
            invoiceNo: formData.invoiceNo.trim(),
            purchaseDate: formData.purchaseDate,
            condition: formData.condition,
            warranty: Math.max(0, Number(formData.warranty) || 0),
            shippingCost: numericShipping,
            extraCost: numericExtra,
            includeShippingInTotal: Boolean(formData.includeShippingInTotal),
            includeExtraInTotal: Boolean(formData.includeExtraInTotal),
            totalCost: nextTotalCost,
            notes: formData.notes.trim()
        };

        if (addPayAmt > 0) {
            const existingPayments = Array.isArray(purchase.payments) ? purchase.payments : [];
            const nextPayments = [
                ...existingPayments,
                {
                    amount: addPayAmt,
                    method: formData.addPaymentMethod,
                    date: new Date().toISOString(),
                    note: formData.addPaymentNote.trim() || "Supplier due settlement"
                }
            ];
            payload.payments = nextPayments;
            payload.paidAmount = roundMoney(existingPaid + addPayAmt);
            if (!purchase.paymentMethod || existingPayments.length === 0) {
                payload.paymentMethod = formData.addPaymentMethod;
            }
        }

        const toastId = toast.loading("Updating purchase record...");
        setSubmitting(true);
        try {
            const { data } = await axios.patch(`http://localhost:5000/purchases/${purchase._id}`, payload);
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update purchase");
            }
            toast.success("Purchase updated successfully", { id: toastId });
            await onUpdated?.();
            onClose?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to update purchase", {
                id: toastId
            });
        } finally {
            setSubmitting(false);
        }
    };

    const invoiceLabel = purchase.invoiceNo?.trim() || `PO-${String(purchase._id).slice(-6).toUpperCase()}`;

    const modalContent = (
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-2xl bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl text-left max-h-[92vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={18} />
                </button>

                {/* Header */}
                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                        <FileText size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg font-bold text-slate-900">Edit Purchase</h3>
                            <span className="badge badge-sm font-mono bg-indigo-50 text-indigo-700 border-indigo-200 font-bold">
                                {invoiceLabel}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {purchase.productName || "Product"} • Supplier: {purchase.supplierName || purchase.supplier?.name || "Vendor"}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Common Purchase Info */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <FileText size={14} className="text-indigo-600" />
                            <span>Purchase Details</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Invoice / Challan #
                                </label>
                                <input
                                    type="text"
                                    name="invoiceNo"
                                    value={formData.invoiceNo}
                                    onChange={handleChange}
                                    placeholder="e.g. PO-2026-001"
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Purchase Date
                                </label>
                                <input
                                    type="date"
                                    name="purchaseDate"
                                    value={formData.purchaseDate}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Condition
                                </label>
                                <select
                                    name="condition"
                                    value={formData.condition}
                                    onChange={handleChange}
                                    className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                >
                                    {CONDITIONS.map((c) => (
                                        <option key={c.value} value={c.value}>
                                            {c.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Warranty (Months)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    name="warranty"
                                    value={formData.warranty}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Notes / Remarks
                                </label>
                                <input
                                    type="text"
                                    name="notes"
                                    value={formData.notes}
                                    onChange={handleChange}
                                    placeholder="Optional purchase notes..."
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Shipping & Extra Costs */}
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <Truck size={14} className="text-amber-600" />
                            <span>Shipping &amp; Extra Costs</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-semibold text-slate-600 block">
                                    Shipping Cost (৳)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    name="shippingCost"
                                    value={formData.shippingCost}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600">
                                    <input
                                        type="checkbox"
                                        name="includeShippingInTotal"
                                        checked={formData.includeShippingInTotal}
                                        onChange={handleChange}
                                        className="checkbox checkbox-xs checkbox-primary rounded"
                                    />
                                    <span>Include in supplier total</span>
                                </label>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-semibold text-slate-600 block">
                                    Extra Cost (৳)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    name="extraCost"
                                    value={formData.extraCost}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600">
                                    <input
                                        type="checkbox"
                                        name="includeExtraInTotal"
                                        checked={formData.includeExtraInTotal}
                                        onChange={handleChange}
                                        className="checkbox checkbox-xs checkbox-primary rounded"
                                    />
                                    <span>Include in supplier total</span>
                                </label>
                            </div>
                        </div>

                        {/* Live Cost & Due Summary */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Subtotal</span>
                                <span className="font-mono font-bold text-slate-800">
                                    ৳{subtotal.toLocaleString()}
                                </span>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Cost</span>
                                <span className="font-mono font-bold text-slate-900">
                                    ৳{nextTotalCost.toLocaleString()}
                                </span>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Paid</span>
                                <span className="font-mono font-bold text-emerald-600">
                                    ৳{existingPaid.toLocaleString()}
                                </span>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Due</span>
                                <span className={`font-mono font-bold ${remainingDue > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                    ৳{remainingDue.toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Record Supplier Due Payment */}
                    {remainingDue > 0 && (
                        <div className="space-y-3 pt-3 border-t border-slate-100 bg-rose-50/50 p-3.5 rounded-xl border border-rose-200">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                                    <DollarSign size={14} className="text-rose-600" />
                                    <span>Record Supplier Payment</span>
                                </h4>
                                <span className="text-xs font-bold font-mono text-rose-700">
                                    Due: ৳{remainingDue.toLocaleString()}
                                    {numericAddPay > 0 && ` → ৳${remainingAfterPay.toLocaleString()}`}
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="text-[11px] font-semibold text-slate-700">
                                            Payment Amount (৳)
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setFormData((prev) => ({ ...prev, addPaymentAmount: String(remainingDue) }))}
                                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                        >
                                            Full Due (৳{remainingDue.toLocaleString()})
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        max={remainingDue}
                                        step="any"
                                        name="addPaymentAmount"
                                        value={formData.addPaymentAmount}
                                        onChange={handleChange}
                                        placeholder={`Max ৳${remainingDue}`}
                                        className="input input-sm h-9 w-full bg-white border-rose-300 rounded-lg text-xs font-bold text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                        Payment Method
                                    </label>
                                    <select
                                        name="addPaymentMethod"
                                        value={formData.addPaymentMethod}
                                        onChange={handleChange}
                                        className="select select-sm h-9 w-full bg-white border-rose-300 rounded-lg text-xs text-slate-900"
                                    >
                                        {PAYMENT_METHODS.map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="sm:col-span-2">
                                    <input
                                        type="text"
                                        name="addPaymentNote"
                                        value={formData.addPaymentNote}
                                        onChange={handleChange}
                                        placeholder="Payment reference / note (optional)..."
                                        className="input input-sm h-8 w-full bg-white border-rose-200 rounded-lg text-xs text-slate-800"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Modal Footer */}
                    <div className="flex items-center justify-between flex-wrap gap-2.5 pt-4 border-t border-slate-100">
                        <Link
                            href={`/purchase/${purchase._id}/edit`}
                            onClick={() => onClose?.()}
                            title="Open advanced purchase editor (product, supplier, variants, prices, IMEIs, payments)"
                            className="btn btn-sm bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-indigo-200 hover:border-indigo-300 rounded-xl px-3.5 gap-1.5 cursor-pointer"
                        >
                            <SlidersHorizontal size={14} />
                            <span>Advanced Edit</span>
                        </Link>

                        <div className="flex items-center gap-2.5">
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
                                disabled={submitting}
                                className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white border-none rounded-xl px-5 cursor-pointer"
                            >
                                {submitting ? (
                                    <>
                                        <span className="loading loading-spinner loading-xs" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <span>Save Changes</span>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
            <div className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
        </dialog>
    );

    return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
};

export default EditPurchaseModal;
