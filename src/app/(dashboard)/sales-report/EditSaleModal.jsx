"use client";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import {
    AlertCircle,
    Barcode,
    Calendar,
    CreditCard,
    FileText,
    Lock,
    MapPin,
    Package,
    Pencil,
    Phone,
    ShieldCheck,
    Smartphone,
    Tag,
    Truck,
    User,
    X,
} from "lucide-react";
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

const PRICE_TYPES = [
    { value: "mrp", label: "MRP" },
    { value: "retailPrice", label: "Retail Price" },
];

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const normalizeDateInput = (val) => {
    if (!val) return "";
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
    }
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return "";
        return dt.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
    } catch {
        return "";
    }
};

const resolveInitialItems = (sale) => {
    const rawItems = Array.isArray(sale?.items) ? sale.items : [];
    return rawItems.map((it, idx) => {
        const qty = Math.max(1, Number(it?.quantity) || 1);
        const unitPrice =
            it?.unitPrice !== undefined && it?.unitPrice !== null
                ? Number(it.unitPrice) || 0
                : round2((Number(it?.total) || 0) / qty);
        return {
            key: it?.variantId || it?.productId || `item-${idx}`,
            name: it?.name || "Unnamed Item",
            variantTitle: it?.variantTitle || "",
            barcode: it?.barcode || "",
            quantity: qty,
            returnedQuantity: Number(it?.returnedQuantity) || 0,
            unitPrice: String(unitPrice),
            warranty: String(Number(it?.warranty) || 0),
            hasImei: Boolean(it?.hasImei || (Array.isArray(it?.imeis) && it.imeis.length > 0)),
            imeis: Array.isArray(it?.imeis) ? it.imeis : [],
        };
    });
};

const EditSaleModal = ({ sale, isOpen, onClose, onUpdated }) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    const [customerName, setCustomerName] = useState(
        () => sale?.customer?.name || "Walk-In Customer"
    );
    const [customerPhone, setCustomerPhone] = useState(
        () => sale?.customer?.phone || ""
    );
    const [customerAddress, setCustomerAddress] = useState(
        () => sale?.customer?.address || ""
    );
    const [saleDate, setSaleDate] = useState(() =>
        normalizeDateInput(sale?.saleDate || sale?.createdAt)
    );
    const [priceType, setPriceType] = useState(() => {
        const raw = sale?.priceType || sale?.items?.[0]?.priceType || "mrp";
        return raw === "retailPrice" ? "retailPrice" : "mrp";
    });
    const [items, setItems] = useState(() => resolveInitialItems(sale));
    const [discountType, setDiscountType] = useState(() =>
        sale?.discountType === "percent" ? "percent" : "flat"
    );
    const [discountValue, setDiscountValue] = useState(() =>
        String(Number(sale?.discountValue) || 0)
    );
    const [deliveryFee, setDeliveryFee] = useState(() =>
        String(Number(sale?.deliveryFee) || 0)
    );
    const [paymentMethod, setPaymentMethod] = useState(() => {
        const initial = String(sale?.paymentMethod || "").trim();
        const match = PAYMENT_METHODS.find(
            (m) => m.toLowerCase() === initial.toLowerCase()
        );
        return match || "Cash";
    });
    const [paidAmount, setPaidAmount] = useState(() =>
        String(Number(sale?.paidAmount) || 0)
    );
    const [note, setNote] = useState(() => sale?.note || "");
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

    const isExchangeSale = Boolean(
        sale.isExchange || sale.saleType === "exchange" || sale.exchangeId || sale.exchangeNo
    );
    const isCancelled = String(sale.orderStatus || "").toLowerCase() === "cancelled";
    const hasReturns = Boolean(
        String(sale.returnStatus || "none").toLowerCase() !== "none" ||
            (Array.isArray(sale.returnRecords) && sale.returnRecords.length > 0) ||
            (Array.isArray(sale.returns) && sale.returns.length > 0) ||
            Number(sale.refundAmount) > 0 ||
            Number(sale.cashRefunded) > 0 ||
            (Array.isArray(sale.items) && sale.items.some((it) => Number(it?.returnedQuantity) > 0))
    );
    const financialLocked = hasReturns || isExchangeSale || isCancelled;
    const allLocked = isExchangeSale || isCancelled;

    const handleItemFieldChange = (index, field, value) => {
        if (value !== "" && Number(value) < 0) return;
        setErrorMsg("");
        setItems((prev) =>
            prev.map((it, idx) => (idx === index ? { ...it, [field]: value } : it))
        );
    };

    // Live derived invoice totals
    const subtotal = round2(
        items.reduce((sum, it) => {
            const unit = Math.max(0, Number(it.unitPrice) || 0);
            return sum + unit * it.quantity;
        }, 0)
    );
    const numericDiscountVal = Math.max(0, Number(discountValue) || 0);
    const discountAmount = round2(
        discountType === "percent"
            ? Math.min(subtotal, (subtotal * Math.min(100, numericDiscountVal)) / 100)
            : Math.min(subtotal, numericDiscountVal)
    );
    const numericDelivery = Math.max(0, Number(deliveryFee) || 0);
    const totalPayable = round2(Math.max(0, subtotal - discountAmount + numericDelivery));
    const numericPaid = Math.max(0, Number(paidAmount) || 0);
    const cashRefunded = round2(
        Math.max(0, Number(sale?.cashRefunded ?? sale?.refundAmount) || 0)
    );
    const isOverpaid = !hasReturns && numericPaid > totalPayable;
    const dueAmount = hasReturns
        ? round2(Math.max(0, Number(sale?.dueAmount) || 0))
        : round2(Math.max(0, totalPayable - numericPaid));
    const paymentStatus =
        dueAmount === 0 ? "paid" : numericPaid > 0 ? "partial" : "due";

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (allLocked || submitting) return;

        if (!hasReturns) {
            for (let idx = 0; idx < items.length; idx++) {
                const parsedUnit = Number(items[idx].unitPrice);
                if (items[idx].unitPrice === "" || !Number.isFinite(parsedUnit) || parsedUnit < 0) {
                    setErrorMsg(`Please enter a valid unit price for "${items[idx].name}".`);
                    return;
                }
            }
            if (isOverpaid) {
                setErrorMsg(
                    `Paid amount (${fmt(numericPaid)}) cannot exceed total payable (${fmt(totalPayable)}).`
                );
                return;
            }
        }

        for (let idx = 0; idx < items.length; idx++) {
            const parsedWarranty = Number(items[idx].warranty || 0);
            if (!Number.isFinite(parsedWarranty) || parsedWarranty < 0) {
                setErrorMsg(`Please enter a valid warranty duration for "${items[idx].name}".`);
                return;
            }
        }

        const payload = {
            customer: {
                name: customerName.trim() || "Walk-In Customer",
                phone: customerPhone.trim(),
                address: customerAddress.trim(),
            },
            note: note.trim(),
            items: items.map((it) => ({
                warranty: Math.max(0, Math.round(Number(it.warranty) || 0)),
                ...(!hasReturns ? { unitPrice: round2(Math.max(0, Number(it.unitPrice) || 0)) } : {}),
            })),
            ...(!hasReturns
                ? {
                    saleDate: saleDate || undefined,
                    priceType,
                    discountType,
                    discountValue: round2(Math.max(0, Number(discountValue) || 0)),
                    deliveryFee: round2(Math.max(0, Number(deliveryFee) || 0)),
                    paymentMethod,
                    paidAmount: round2(Math.max(0, Number(paidAmount) || 0)),
                }
                : {}),
        };

        setErrorMsg("");
        setSubmitting(true);
        try {
            const { data } = await axiosInstance.patch(
                `/sales/${encodeURIComponent(sale._id)}`,
                payload
            );
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update sale");
            }
            await onUpdated?.(data);
            onClose?.();
            toast.success(
                data?.message || `Sale ${sale.invoiceNo || ""} updated successfully`
            );
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                err?.message ||
                "Failed to update sale";
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <dialog
            className="modal modal-open modal-middle z-50"
            aria-labelledby="edit-sale-modal-title"
        >
            <div className="modal-box max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden p-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl text-left">
                {/* Sticky Header */}
                <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/70 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <Pencil size={19} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3
                                    id="edit-sale-modal-title"
                                    className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                                >
                                    Edit Sale
                                </h3>
                                {sale.invoiceNo && (
                                    <span className="badge badge-sm font-mono bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 font-bold">
                                        {sale.invoiceNo}
                                    </span>
                                )}
                                <span
                                    className={`badge badge-sm font-semibold capitalize ${
                                        paymentStatus === "paid"
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : paymentStatus === "partial"
                                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                                : "bg-rose-50 text-rose-700 border-rose-200"
                                    }`}
                                >
                                    {paymentStatus}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Update customer info, item pricing, discount, delivery, and payment details.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => !submitting && onClose?.()}
                        disabled={submitting}
                        aria-label="Close edit sale modal"
                        className="btn btn-sm btn-circle btn-ghost text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer shrink-0"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* Form Body + Footer */}
                <form
                    onSubmit={handleSubmit}
                    className="flex flex-col flex-1 min-h-0"
                >
                    <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-5">
                        {/* Exchange / Cancelled Block Banner */}
                        {isExchangeSale && (
                            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950">
                                <Lock size={15} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>
                                    This invoice was created from a device exchange. Please edit it from the{" "}
                                    <strong>All Exchanges</strong> page so trade-in stock and settlement records stay in sync.
                                </span>
                            </div>
                        )}

                        {!isExchangeSale && isCancelled && (
                            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-800">
                                <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>Cancelled sales cannot be edited.</span>
                            </div>
                        )}

                        {/* Returned Sale Partial-Lock Notice */}
                        {!allLocked && hasReturns && (
                            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950">
                                <Lock size={15} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>
                                    This sale has processed return(s). You can update{" "}
                                    <strong>customer details, item warranties, and note</strong>—pricing, date, and payment fields are locked to preserve return accounting.
                                </span>
                            </div>
                        )}

                        {/* Error Banner */}
                        {errorMsg && (
                            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {/* Section 1: Customer & Invoice Info */}
                        <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 rounded-xl p-4 space-y-3.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                <User size={13} className="text-blue-600" aria-hidden="true" />
                                Customer &amp; Invoice Details
                            </h4>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-customer-name"
                                        className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                                    >
                                        Customer Name
                                    </label>
                                    <input
                                        id="edit-sale-customer-name"
                                        type="text"
                                        disabled={allLocked || submitting}
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                        placeholder="Walk-In Customer"
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-customer-phone"
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        <Phone size={12} className="text-slate-400" aria-hidden="true" />
                                        <span>Customer Phone</span>
                                    </label>
                                    <input
                                        id="edit-sale-customer-phone"
                                        type="text"
                                        disabled={allLocked || submitting}
                                        value={customerPhone}
                                        onChange={(e) => setCustomerPhone(e.target.value)}
                                        placeholder="01XXXXXXXXX"
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <label
                                        htmlFor="edit-sale-customer-address"
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        <MapPin size={12} className="text-slate-400" aria-hidden="true" />
                                        <span>Customer Address</span>
                                    </label>
                                    <input
                                        id="edit-sale-customer-address"
                                        type="text"
                                        disabled={allLocked || submitting}
                                        value={customerAddress}
                                        onChange={(e) => setCustomerAddress(e.target.value)}
                                        placeholder="Optional delivery or customer address"
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-date"
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        <Calendar size={12} className="text-slate-400" aria-hidden="true" />
                                        <span>Sale Date</span>
                                    </label>
                                    <input
                                        id="edit-sale-date"
                                        type="date"
                                        disabled={financialLocked || submitting}
                                        value={saleDate}
                                        onChange={(e) => {
                                            setErrorMsg("");
                                            setSaleDate(e.target.value);
                                        }}
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                    <div className="space-y-1">
                                        <label
                                            htmlFor="edit-sale-price-type"
                                            className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                        >
                                            <Tag size={12} className="text-slate-400" aria-hidden="true" />
                                            <span>Price Tier</span>
                                        </label>
                                        <select
                                            id="edit-sale-price-type"
                                            disabled={financialLocked || submitting}
                                            value={priceType}
                                            onChange={(e) => {
                                                setErrorMsg("");
                                                setPriceType(e.target.value);
                                            }}
                                            className="select select-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                        >
                                            {PRICE_TYPES.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1">
                                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                            Order Status
                                        </span>
                                        <div className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 capitalize">
                                            <span>{sale.orderStatus || "completed"}</span>
                                            <Lock size={11} className="text-slate-400" aria-hidden="true" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Section 2: Sold Items (Unit Price & Warranty) */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                    <Package size={13} className="text-blue-600" aria-hidden="true" />
                                    Sold Items ({items.length})
                                </h4>
                                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                    Subtotal: <strong className="text-slate-800 dark:text-slate-200">{fmt(subtotal)}</strong>
                                </span>
                            </div>

                            <div className="space-y-2.5">
                                {items.map((it, idx) => {
                                    const lineTotal = round2(
                                        Math.max(0, Number(it.unitPrice) || 0) * it.quantity
                                    );
                                    return (
                                        <div
                                            key={`${it.key}-${idx}`}
                                            className="p-3.5 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                                            {it.name}
                                                        </span>
                                                        {it.variantTitle && (
                                                            <span className="badge badge-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600 font-medium">
                                                                {it.variantTitle}
                                                            </span>
                                                        )}
                                                        {it.barcode && (
                                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                                                <Barcode size={10} aria-hidden="true" />
                                                                {it.barcode}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                                        Qty: <strong>{it.quantity}</strong>
                                                        {it.returnedQuantity > 0
                                                            ? ` • Returned: ${it.returnedQuantity}`
                                                            : ""}
                                                    </p>
                                                </div>

                                                <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                                                    {fmt(lineTotal)}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div className="space-y-1">
                                                    <label
                                                        htmlFor={`edit-sale-unit-price-${idx}`}
                                                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block"
                                                    >
                                                        Unit Price (৳)
                                                    </label>
                                                    <input
                                                        id={`edit-sale-unit-price-${idx}`}
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        disabled={financialLocked || submitting}
                                                        value={it.unitPrice}
                                                        onChange={(e) =>
                                                            handleItemFieldChange(idx, "unitPrice", e.target.value)
                                                        }
                                                        className="input input-xs h-8 w-full bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                                    />
                                                </div>

                                                <div className="space-y-1">
                                                    <label
                                                        htmlFor={`edit-sale-warranty-${idx}`}
                                                        className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                                    >
                                                        <ShieldCheck size={11} className="text-slate-400" aria-hidden="true" />
                                                        <span>Warranty (Months)</span>
                                                    </label>
                                                    <input
                                                        id={`edit-sale-warranty-${idx}`}
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        disabled={allLocked || submitting}
                                                        value={it.warranty}
                                                        onChange={(e) =>
                                                            handleItemFieldChange(idx, "warranty", e.target.value)
                                                        }
                                                        className="input input-xs h-8 w-full bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                                    />
                                                </div>
                                            </div>

                                            {it.hasImei && it.imeis.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                                    {it.imeis.map((im, imIdx) => {
                                                        const imei1 =
                                                            typeof im === "object"
                                                                ? im.imei1 || im.imei || ""
                                                                : String(im || "");
                                                        const imei2 =
                                                            typeof im === "object" ? im.imei2 || "" : "";
                                                        if (!imei1) return null;
                                                        return (
                                                            <span
                                                                key={`${imei1}-${imIdx}`}
                                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                                                            >
                                                                <Smartphone size={10} aria-hidden="true" />
                                                                <span>{imei1}</span>
                                                                {imei2 && (
                                                                    <span className="opacity-75">/ {imei2}</span>
                                                                )}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Section 3: Discount, Delivery & Payment */}
                        <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 rounded-xl p-4 space-y-3.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                <CreditCard size={13} className="text-emerald-600" aria-hidden="true" />
                                Pricing &amp; Payment
                            </h4>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-discount-value"
                                        className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                                    >
                                        Discount
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                        <select
                                            aria-label="Discount type"
                                            disabled={financialLocked || submitting}
                                            value={discountType}
                                            onChange={(e) => {
                                                setErrorMsg("");
                                                setDiscountType(e.target.value);
                                            }}
                                            className="select select-sm h-9 w-20 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-blue-500 focus:outline-none shrink-0 disabled:opacity-60"
                                        >
                                            <option value="flat">৳</option>
                                            <option value="percent">%</option>
                                        </select>
                                        <input
                                            id="edit-sale-discount-value"
                                            type="number"
                                            min="0"
                                            step="any"
                                            disabled={financialLocked || submitting}
                                            value={discountValue}
                                            onChange={(e) => {
                                                if (e.target.value !== "" && Number(e.target.value) < 0) return;
                                                setErrorMsg("");
                                                setDiscountValue(e.target.value);
                                            }}
                                            className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-delivery-fee"
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        <Truck size={12} className="text-slate-400" aria-hidden="true" />
                                        <span>Delivery Fee (৳)</span>
                                    </label>
                                    <input
                                        id="edit-sale-delivery-fee"
                                        type="number"
                                        min="0"
                                        step="any"
                                        disabled={financialLocked || submitting}
                                        value={deliveryFee}
                                        onChange={(e) => {
                                            if (e.target.value !== "" && Number(e.target.value) < 0) return;
                                            setErrorMsg("");
                                            setDeliveryFee(e.target.value);
                                        }}
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label
                                        htmlFor="edit-sale-payment-method"
                                        className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
                                    >
                                        Payment Method
                                    </label>
                                    <select
                                        id="edit-sale-payment-method"
                                        disabled={financialLocked || submitting}
                                        value={paymentMethod}
                                        onChange={(e) => {
                                            setErrorMsg("");
                                            setPaymentMethod(e.target.value);
                                        }}
                                        className="select select-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    >
                                        {PAYMENT_METHODS.map((method) => (
                                            <option key={method} value={method}>
                                                {method}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                        <label
                                            htmlFor="edit-sale-paid-amount"
                                            className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                                        >
                                            Paid Amount (৳)
                                        </label>
                                        {!financialLocked && numericPaid !== totalPayable && (
                                            <button
                                                type="button"
                                                disabled={submitting}
                                                onClick={() => {
                                                    setErrorMsg("");
                                                    setPaidAmount(String(totalPayable));
                                                }}
                                                className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                                            >
                                                Set Full
                                            </button>
                                        )}
                                    </div>
                                    <input
                                        id="edit-sale-paid-amount"
                                        type="number"
                                        min="0"
                                        step="any"
                                        disabled={financialLocked || submitting}
                                        value={paidAmount}
                                        onChange={(e) => {
                                            if (e.target.value !== "" && Number(e.target.value) < 0) return;
                                            setErrorMsg("");
                                            setPaidAmount(e.target.value);
                                        }}
                                        className={`input input-sm h-9 w-full bg-white dark:bg-slate-900 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none disabled:opacity-60 ${
                                            isOverpaid
                                                ? "border-rose-400 focus:border-rose-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-blue-500"
                                        }`}
                                    />
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <label
                                        htmlFor="edit-sale-note"
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        <FileText size={12} className="text-slate-400" aria-hidden="true" />
                                        <span>Note</span>
                                    </label>
                                    <input
                                        id="edit-sale-note"
                                        type="text"
                                        disabled={allLocked || submitting}
                                        value={note}
                                        onChange={(e) => setNote(e.target.value)}
                                        placeholder="Optional invoice note or reference"
                                        className="input input-sm h-9 w-full bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                                    />
                                </div>
                            </div>

                            {/* Live Summary Strip */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-200/80 dark:border-slate-700 text-xs">
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Total Payable
                                    </span>
                                    <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                                        {fmt(totalPayable)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Discount
                                    </span>
                                    <span className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                        -{fmt(discountAmount)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        {isOverpaid ? "Exceeds Payable" : "Remaining Due"}
                                    </span>
                                    <span
                                        className={`text-sm font-extrabold tabular-nums ${
                                            isOverpaid || dueAmount > 0
                                                ? "text-rose-600 dark:text-rose-400"
                                                : "text-emerald-600 dark:text-emerald-400"
                                        }`}
                                    >
                                        {isOverpaid
                                            ? `+${fmt(round2(numericPaid - totalPayable))}`
                                            : dueAmount === 0
                                                ? "Settled (৳0)"
                                                : fmt(dueAmount)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Refunded
                                    </span>
                                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                        {fmt(cashRefunded)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Sticky Footer */}
                    <div className="flex items-center justify-end gap-2.5 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => onClose?.()}
                            className="btn btn-sm h-9 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 border-none font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={allLocked || submitting || isOverpaid}
                            className="btn btn-sm h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white border-none font-semibold cursor-pointer"
                        >
                            {submitting ? (
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="loading loading-spinner loading-xs" />
                                    Saving...
                                </span>
                            ) : (
                                "Save Changes"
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

export default EditSaleModal;
