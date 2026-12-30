"use client";
import React, { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import {
    AlertCircle,
    ArrowLeft,
    Barcode,
    Boxes,
    Building2,
    Calendar,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    CreditCard,
    DollarSign,
    Edit,
    ExternalLink,
    FileText,
    Layers,
    Mail,
    MapPin,
    Package,
    Phone,
    Plus,
    Printer,
    Receipt,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    ShoppingCart,
    Smartphone,
    Truck,
    User,
    Wallet,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import EditSupplier from "../EditSupplier";
import SendToSupplierModal from "@/Components/Modals/SendToSupplierModal";
import SettleSupplierReturnModal from "@/Components/Modals/SettleSupplierReturnModal";
import PaySupplierDueModal from "@/Components/Modals/PaySupplierDueModal";
import SupplierPaymentVoucherModal, { getPaymentTypeMeta } from "@/Components/Modals/SupplierPaymentVoucherModal";
import ReturnStatusBadge from "@/Components/Returns/ReturnStatusBadge";
import InfoTooltip from "@/Components/InfoTooltip";

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDateSafe = (d) => {
    if (!d) return "—";
    try {
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return format(dt, "dd MMM yyyy");
    } catch {
        return String(d);
    }
};

export default function SupplierDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const [isEditOpen, setIsEditOpen] = useState(false);
    const [activeSectionTab, setActiveSectionTab] = useState("all"); // 'all' | 'returns' | 'products' | 'purchases' | 'payments'
    const [productSearch, setProductSearch] = useState("");
    const [purchaseSearch, setPurchaseSearch] = useState("");
    const [expandedPurchases, setExpandedPurchases] = useState({});
    const [sendModalTarget, setSendModalTarget] = useState(null);
    const [settleModalTarget, setSettleModalTarget] = useState(null);
    const [payDueTarget, setPayDueTarget] = useState(null);
    const [paymentTypeFilter, setPaymentTypeFilter] = useState("all"); // 'all' | 'due_payments' | 'initial_purchase_payment'
    const [expandedVouchers, setExpandedVouchers] = useState({});
    const [selectedVoucher, setSelectedVoucher] = useState(null);

    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ["supplier-details", id],
        queryFn: async () => {
            const { data: res } = await axiosInstance.get(`/supplier/${id}/details`);
            return res;
        },
        enabled: Boolean(id),
    });

    const supplier = data?.supplier || null;
    const stats = data?.stats || {
        totalProducts: 0,
        liveStockFromSupplier: 0,
        totalPurchases: 0,
        totalPurchasedUnits: 0,
        totalInvestment: 0,
        totalPaid: 0,
        totalDue: 0,
        pendingInShopUnits: 0,
        sentToSupplierUnits: 0,
        pendingReturnUnits: 0,
        pendingReturnValue: 0,
        totalSendingCost: 0,
        settledReturnUnits: 0,
    };
    const pendingReturns = useMemo(
        () => (Array.isArray(data?.pendingReturns) ? data.pendingReturns : []),
        [data]
    );
    const sentReturns = useMemo(
        () => (Array.isArray(data?.sentReturns) ? data.sentReturns : []),
        [data]
    );
    const activeSupplierReturns = useMemo(
        () =>
            Array.isArray(data?.activeSupplierReturns)
                ? data.activeSupplierReturns
                : [...pendingReturns, ...sentReturns],
        [data, pendingReturns, sentReturns]
    );
    const returnHistory = useMemo(
        () => (Array.isArray(data?.returnHistory) ? data.returnHistory : []),
        [data]
    );
    const products = useMemo(
        () => (Array.isArray(data?.products) ? data.products : []),
        [data]
    );
    const purchases = useMemo(
        () => (Array.isArray(data?.purchases) ? data.purchases : []),
        [data]
    );
    const paymentHistory = useMemo(
        () => (Array.isArray(data?.paymentHistory) ? data.paymentHistory : []),
        [data]
    );

    const filteredPaymentHistory = useMemo(() => {
        if (paymentTypeFilter === "all") return paymentHistory;
        if (paymentTypeFilter === "due_payments") {
            return paymentHistory.filter(
                (v) => v.type === "due_payment_single" || v.type === "due_payment_fifo"
            );
        }
        return paymentHistory.filter((v) => v.type === paymentTypeFilter);
    }, [paymentHistory, paymentTypeFilter]);

    const toggleVoucherExpand = (vKey) => {
        setExpandedVouchers((prev) => ({ ...prev, [vKey]: !prev[vKey] }));
    };

    const handleDuePaid = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["supplier-details", id] }),
            queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
            queryClient.invalidateQueries({ queryKey: ["supplier-payments"] }),
            queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
            queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
        ]);
        await refetch();
    };

    const filteredProducts = useMemo(() => {
        const q = productSearch.trim().toLowerCase();
        if (!q) return products;
        return products.filter((p) =>
            `${p.name || ""} ${p.brand || ""} ${p.model || ""} ${(p.variants || [])
                .map((v) => v.barcode)
                .join(" ")}`
                .toLowerCase()
                .includes(q)
        );
    }, [products, productSearch]);

    const filteredPurchases = useMemo(() => {
        const q = purchaseSearch.trim().toLowerCase();
        if (!q) return purchases;
        return purchases.filter((pur) =>
            `${pur.invoiceNo || ""} ${pur.productName || ""} ${pur.condition || ""} ${(pur.variants || [])
                .map((v) => `${v.title} ${v.barcode}`)
                .join(" ")}`
                .toLowerCase()
                .includes(q)
        );
    }, [purchases, purchaseSearch]);

    const togglePurchaseExpand = (purId) => {
        setExpandedPurchases((prev) => ({
            ...prev,
            [purId]: !prev[purId],
        }));
    };

    if (isLoading) {
        return (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 animate-pulse">
                <div className="h-9 bg-slate-200 rounded-xl w-64" />
                <div className="h-36 bg-white border border-slate-200 rounded-2xl" />
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div key={n} className="h-24 bg-white border border-slate-200 rounded-2xl" />
                    ))}
                </div>
                <div className="h-72 bg-white border border-slate-200 rounded-2xl" />
            </div>
        );
    }

    if (isError || !supplier) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4 my-14">
                <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
                    <AlertCircle size={32} />
                </div>
                <h1 className="text-xl font-bold text-slate-900">Supplier Not Found</h1>
                <p className="text-sm text-slate-500">
                    Could not find supplier record for ID:{" "}
                    <span className="font-mono font-semibold">{id}</span>.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/supplier")}
                        className="btn btn-sm bg-white border-slate-300 text-slate-700 gap-1.5"
                    >
                        <ArrowLeft size={15} /> Back to Suppliers
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-blue-600 text-white border-none gap-1.5"
                    >
                        <RefreshCw size={15} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-6">
            {/* Top Breadcrumb & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <nav className="flex items-center gap-2 text-xs text-slate-500">
                    <Link
                        href="/supplier"
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-blue-600"
                    >
                        <ArrowLeft size={14} /> Suppliers
                    </Link>
                    <span>/</span>
                    <span className="font-bold text-slate-800">{supplier.name}</span>
                </nav>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={14} /> Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsEditOpen(true)}
                        className="btn btn-sm bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <Edit size={14} /> Edit Supplier
                    </button>
                    <Link
                        href="/new-purchase"
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl gap-1.5 font-semibold"
                    >
                        <Plus size={15} /> New Purchase
                    </Link>
                </div>
            </div>

            {/* Supplier Profile Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                    <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-lg shrink-0 shadow-sm shadow-blue-200">
                            {supplier.name?.slice(0, 2).toUpperCase() || "SU"}
                        </div>
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                                    {supplier.name}
                                </h1>
                                {stats.pendingReturnUnits > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        <RotateCcw size={13} />
                                        {stats.pendingReturnUnits}{" "}
                                        {stats.pendingReturnUnits === 1
                                            ? "Product to Return"
                                            : "Products to Return"}{" "}
                                        ({fmt(stats.pendingReturnValue)})
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        <CheckCircle2 size={12} /> No Pending Returns
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                                {supplier.contactPerson && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <User size={13} className="text-slate-400" />
                                        <strong>{supplier.contactPerson}</strong>
                                    </span>
                                )}
                                {supplier.phone && (
                                    <span className="inline-flex items-center gap-1.5 font-mono">
                                        <Phone size={13} className="text-slate-400" />
                                        {supplier.phone}
                                    </span>
                                )}
                                {supplier.email && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <Mail size={13} className="text-slate-400" />
                                        {supplier.email}
                                    </span>
                                )}
                                {supplier.address && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <MapPin size={13} className="text-slate-400" />
                                        {supplier.address}
                                    </span>
                                )}
                            </div>

                            {supplier.notes && (
                                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 max-w-2xl">
                                    Note: {supplier.notes}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="text-xs text-slate-500 lg:text-right space-y-1 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                        <div>
                            Registered:{" "}
                            <strong className="text-slate-800">
                                {formatDateSafe(supplier.createdAt)}
                            </strong>
                        </div>
                        <div>
                            Last Updated:{" "}
                            <strong className="text-slate-800">
                                {formatDateSafe(supplier.updatedAt || supplier.createdAt)}
                            </strong>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                            ID: {supplier._id}
                        </div>
                    </div>
                </div>
            </section>

            {/* 6 KPI Stat Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Supplied Products
                    </span>
                    <p className="text-xl font-black text-slate-900 mt-1">
                        {stats.totalProducts}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Catalog items</p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-2xs">
                    <InfoTooltip text="Units currently left in store that were purchased from this supplier only.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block w-fit">
                            Current Stock
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-emerald-700 mt-1">
                        {stats.liveStockFromSupplier} Units
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">From this vendor</p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                        Total Buy Orders
                    </span>
                    <p className="text-xl font-black text-slate-900 mt-1">
                        {stats.totalPurchases}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {stats.totalPurchasedUnits} total units bought
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Total Investment
                    </span>
                    <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                        {fmt(stats.totalInvestment)}
                    </p>
                    <p className="text-[11px] text-emerald-600 font-semibold mt-0.5 tabular-nums">
                        Paid: {fmt(stats.totalPaid)}
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-2xs flex flex-col justify-between gap-2">
                    <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500 block">
                            Supplier Due
                        </span>
                        <p className="text-xl font-black text-rose-600 mt-1 tabular-nums">
                            {fmt(stats.totalDue)}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Unpaid vendor balance</p>
                    </div>
                    {stats.totalDue > 0 && (
                        <button
                            type="button"
                            onClick={() => setPayDueTarget({ mode: "supplier" })}
                            className="btn btn-xs h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1 self-start cursor-pointer"
                        >
                            <CreditCard size={12} />
                            Pay Due
                        </button>
                    )}
                </div>

                <div
                    className={`rounded-2xl p-4 border shadow-2xs ${
                        stats.pendingReturnUnits > 0
                            ? "bg-amber-50/70 border-amber-300"
                            : "bg-white border-slate-200"
                    }`}
                >
                    <InfoTooltip text="Damaged or defective customer-returned units waiting to be returned or claimed from this supplier.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block w-fit">
                            Pending Return
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-amber-800 mt-1 tabular-nums">
                        {stats.pendingReturnUnits} Units
                    </p>
                    <p className="text-[11px] text-amber-700 font-semibold mt-0.5 tabular-nums">
                        Claim: {fmt(stats.pendingReturnValue)}
                    </p>
                </div>
            </section>

            {/* Quick Section Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                {[
                    { id: "all", label: "All Overview" },
                    {
                        id: "returns",
                        label: `Supplier Returns (${activeSupplierReturns.length} Active)`,
                    },
                    { id: "products", label: `Current Products (${products.length})` },
                    { id: "purchases", label: `Purchase History (${purchases.length})` },
                    { id: "payments", label: `Payment History (${paymentHistory.length})` },
                ].map((tab) => {
                    const active = activeSectionTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveSectionTab(tab.id)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                active
                                    ? "bg-blue-600 text-white shadow-xs"
                                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* SECTION 1: Pending Send & Sent to Supplier Returns & History */}
            {(activeSectionTab === "all" || activeSectionTab === "returns") &&
                (activeSupplierReturns.length > 0 ||
                    returnHistory.length > 0 ||
                    activeSectionTab === "returns") && (
                    <section className="bg-white border border-amber-200 rounded-2xl shadow-2xs overflow-hidden">
                        <div className="px-5 py-4 border-b border-amber-200/80 bg-amber-50/60 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center">
                                    <RotateCcw size={16} />
                                </div>
                                <div>
                                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                                        Damaged Products — {supplier.name}
                                    </h2>
                                    <p className="text-xs text-slate-600">
                                        In shop (Pending Send):{" "}
                                        <strong className="text-amber-800">{stats.pendingInShopUnits ?? pendingReturns.length}</strong>
                                        {" • "}Sent to supplier:{" "}
                                        <strong className="text-indigo-700">{stats.sentToSupplierUnits ?? sentReturns.length}</strong>
                                        {" • "}Claim value:{" "}
                                        <strong className="text-slate-900">{fmt(stats.pendingReturnValue)}</strong>
                                        {Number(stats.totalSendingCost) > 0 && (
                                            <span className="text-amber-800 font-semibold">
                                                {" "}• Sending Cost: {fmt(stats.totalSendingCost)}
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>

                            {pendingReturns.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        setSendModalTarget({
                                            initialRecords: pendingReturns,
                                            defaultSupplierId: supplier._id,
                                        })
                                    }
                                    className="btn btn-xs h-8 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1.5 cursor-pointer"
                                >
                                    <Send size={13} />
                                    Send to Supplier ({pendingReturns.length})
                                </button>
                            )}
                        </div>

                        {activeSupplierReturns.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-500">
                                No pending or sent damaged returns for this supplier right now.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table table-sm w-full text-xs">
                                    <thead>
                                        <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase text-[11px]">
                                            <th>Return #</th>
                                            <th>Product &amp; Variant</th>
                                            <th>IMEI / Barcode</th>
                                            <th className="text-center">Qty</th>
                                            <th className="text-right">Purchase Cost</th>
                                            <th>Reason &amp; Sale</th>
                                            <th>Status</th>
                                            <th className="text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {activeSupplierReturns.map((ret) => {
                                            const qty = Math.max(
                                                1,
                                                Number(ret.pendingQuantity ?? ret.quantity) || 1
                                            );
                                            const uCost =
                                                Number(ret.unitPurchasePrice || ret.unitCostPrice) ||
                                                0;
                                            const imeis = Array.isArray(ret.imeis) ? ret.imeis : [];
                                            const isPendingSend = ret.status === "pending_supplier_return";
                                            const isSent = ret.status === "sent_to_supplier";
                                            const sendCost = Number(ret.sendingCost) || 0;
                                            const takeBackHref = ret.productIdStr
                                                ? `/new-purchase?productId=${encodeURIComponent(ret.productIdStr)}&supplierId=${encodeURIComponent(supplier._id)}`
                                                : `/new-purchase?supplierId=${encodeURIComponent(supplier._id)}`;

                                            return (
                                                <tr
                                                    key={ret._id || ret.returnNo}
                                                    className={`transition-colors ${
                                                        isSent
                                                            ? "bg-indigo-50/25 hover:bg-indigo-50/60"
                                                            : "bg-amber-50/25 hover:bg-amber-50/60"
                                                    }`}
                                                >
                                                    <td className="font-mono font-bold text-slate-800">
                                                        {ret.returnNo}
                                                        <div className="text-[10px] font-sans font-normal text-slate-400">
                                                            {formatDateSafe(ret.returnDate)}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <Link
                                                            href={`/product/${ret.productIdStr}`}
                                                            className="font-bold text-slate-900 hover:text-blue-600"
                                                        >
                                                            {ret.productName}
                                                        </Link>
                                                        <div className="text-[11px] text-slate-500">
                                                            {ret.variantTitle || "Standard"}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        {imeis.length > 0 ? (
                                                            <div className="flex flex-wrap gap-1">
                                                                {imeis.map((im, i) => (
                                                                    <span
                                                                        key={im.imei1 || i}
                                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 font-mono text-[11px] font-semibold text-amber-900"
                                                                    >
                                                                        <Smartphone size={11} />
                                                                        {im.imei1}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700">
                                                                <Barcode size={12} />
                                                                {ret.barcode || "N/A"}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="text-center font-bold text-amber-900">
                                                        {qty}
                                                    </td>
                                                    <td className="text-right font-mono font-bold text-slate-800">
                                                        {fmt(uCost * qty)}
                                                        {qty > 1 && (
                                                            <div className="text-[10px] text-slate-400">
                                                                {fmt(uCost)}/pc
                                                            </div>
                                                        )}
                                                        {sendCost > 0 && (
                                                            <div className="text-[10px] text-amber-700 font-semibold">
                                                                +{fmt(sendCost)} sending
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="max-w-[200px]">
                                                        <div className="truncate font-medium text-slate-700">
                                                            {ret.reason || "Damaged return"}
                                                        </div>
                                                        {ret.invoiceNo && (
                                                            <Link
                                                                href={`/sales-report/${ret.saleIdStr}`}
                                                                className="text-[11px] font-mono text-blue-600 hover:underline"
                                                            >
                                                                Sale #{ret.invoiceNo}
                                                            </Link>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="space-y-0.5">
                                                            <ReturnStatusBadge status={ret.status} />
                                                            {ret.supplierDispatch?.dispatchNo && (
                                                                <div className="font-mono text-[10px] text-indigo-600">
                                                                    {ret.supplierDispatch.dispatchNo}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="text-right">
                                                        {isPendingSend ? (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setSendModalTarget({
                                                                        initialRecord: ret,
                                                                        defaultSupplierId: supplier._id,
                                                                    })
                                                                }
                                                                className="btn btn-xs h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                            >
                                                                <Send size={12} />
                                                                Send
                                                            </button>
                                                        ) : isSent ? (
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <Link
                                                                    href={takeBackHref}
                                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1"
                                                                >
                                                                    <ShoppingCart size={11} />
                                                                    Take Back
                                                                </Link>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSettleModalTarget(ret)}
                                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                                >
                                                                    <RotateCcw size={11} />
                                                                    Refund/Loss
                                                                </button>
                                                            </div>
                                                        ) : null}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Past Settled / Refused Supplier Return History */}
                        {returnHistory.length > 0 && (
                            <div className="border-t border-slate-200 p-4 bg-slate-50/50 space-y-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Completed / Past Return Claims ({returnHistory.length})
                                </h3>
                                <div className="divide-y divide-slate-200/70 border border-slate-200 rounded-xl bg-white overflow-hidden text-xs">
                                    {returnHistory.slice(0, 10).map((rh) => (
                                        <div
                                            key={rh._id || rh.returnNo}
                                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                                        >
                                            <div>
                                                <span className="font-mono font-bold text-slate-700">
                                                    {rh.returnNo}
                                                </span>{" "}
                                                •{" "}
                                                <strong className="text-slate-900">
                                                    {rh.productName}
                                                </strong>{" "}
                                                ({rh.variantTitle || "Standard"} × {rh.quantity})
                                                {rh.supplierResolution?.reason && (
                                                    <span className="text-slate-500">
                                                        {" "}
                                                        — {rh.supplierResolution.reason}
                                                    </span>
                                                )}
                                            </div>
                                            <ReturnStatusBadge
                                                status={rh.status}
                                                resolutionType={rh.supplierResolution?.resolutionType}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                )}

            {/* SECTION 2: All Current Products Supplied by This Vendor */}
            {(activeSectionTab === "all" || activeSectionTab === "products") && (
                <section className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
                                <Layers size={16} />
                            </div>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                                    Current Products from {supplier.name} ({products.length})
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Live inventory, pricing, and pending return flags for all supplied products
                                </p>
                            </div>
                        </div>

                        <div className="relative w-full sm:w-64">
                            <Search
                                size={14}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="text"
                                value={productSearch}
                                onChange={(e) => setProductSearch(e.target.value)}
                                placeholder="Search supplied products..."
                                className="input input-sm h-8 w-full pl-8 pr-7 bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                            {productSearch && (
                                <button
                                    type="button"
                                    onClick={() => setProductSearch("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {filteredProducts.length === 0 ? (
                        <div className="p-10 text-center text-xs text-slate-400">
                            No supplied products found.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="table table-sm w-full text-xs">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase text-[11px]">
                                        <th>Product</th>
                                        <th className="text-center">
                                            <InfoTooltip text="Remaining stock units bought from this supplier only.">
                                                Supplier Stock
                                            </InfoTooltip>
                                        </th>
                                        <th className="text-center">
                                            <InfoTooltip text="Total store stock for this product across all suppliers combined.">
                                                Total Stock
                                            </InfoTooltip>
                                        </th>
                                        <th className="text-right">Retail / MRP</th>
                                        <th>Return / Damage Status</th>
                                        <th className="text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredProducts.map((prod) => {
                                        const pendingQty = Number(prod.pendingSupplierReturnQty) || 0;
                                        const damagedLossQty = Number(prod.damagedLossQty) || 0;

                                        return (
                                            <tr
                                                key={prod._id}
                                                className={`hover:bg-slate-50/70 transition-colors ${
                                                    pendingQty > 0 ? "bg-amber-50/20" : ""
                                                }`}
                                            >
                                                <td>
                                                    <Link
                                                        href={`/product/${prod._id}`}
                                                        className="flex items-center gap-3 group"
                                                    >
                                                        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                                                            {prod.image ? (
                                                                <Image
                                                                    src={customizeImageWidth(prod.image, 60)}
                                                                    alt={prod.name}
                                                                    width={40}
                                                                    height={40}
                                                                    unoptimized
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            ) : (
                                                                <Package size={18} className="text-slate-400" />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-slate-900 group-hover:text-blue-600">
                                                                {prod.name}
                                                            </p>
                                                            <p className="text-[11px] text-slate-500">
                                                                {[prod.brand, prod.model]
                                                                    .filter(Boolean)
                                                                    .join(" • ") || "Standard"}
                                                            </p>
                                                        </div>
                                                    </Link>
                                                </td>
                                                <td className="text-center">
                                                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                                        {prod.supplierStock} Units
                                                    </span>
                                                </td>
                                                <td className="text-center font-semibold text-slate-700">
                                                    {prod.totalStock} Units
                                                </td>
                                                <td className="text-right font-mono">
                                                    <div className="font-bold text-slate-900">
                                                        {prod.minRetailPrice > 0
                                                            ? fmt(prod.minRetailPrice)
                                                            : "—"}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400">
                                                        MRP:{" "}
                                                        {prod.minMrp > 0 ? fmt(prod.minMrp) : "—"}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {pendingQty > 0 && (
                                                            <ReturnStatusBadge
                                                                status="pending_supplier_return"
                                                                count={pendingQty}
                                                            />
                                                        )}
                                                        {damagedLossQty > 0 && (
                                                            <ReturnStatusBadge
                                                                status="damaged_loss"
                                                                count={damagedLossQty}
                                                            />
                                                        )}
                                                        {pendingQty === 0 && damagedLossQty === 0 && (
                                                            <span className="text-slate-400 text-[11px]">
                                                                Healthy
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        {pendingQty > 0 &&
                                                            Array.isArray(prod.pendingSupplierReturns) &&
                                                            prod.pendingSupplierReturns.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setSettleModalTarget(
                                                                            prod.pendingSupplierReturns
                                                                        )
                                                                    }
                                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                                >
                                                                    <RotateCcw size={11} />
                                                                    Return ({pendingQty})
                                                                </button>
                                                            )}
                                                        <Link
                                                            href={`/new-purchase?productId=${prod._id}`}
                                                            className="btn btn-xs h-7 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold"
                                                        >
                                                            Restock
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* SECTION 3: Full Product Buy / Purchase History from This Supplier */}
            {(activeSectionTab === "all" || activeSectionTab === "purchases") && (
                <section className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                                <FileText size={16} />
                            </div>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                                    Product Buy History from {supplier.name} ({purchases.length})
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Complete purchase invoices, variant quantities, purchase prices, IMEIs, and payment status
                                </p>
                            </div>
                        </div>

                        <div className="relative w-full sm:w-64">
                            <Search
                                size={14}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="text"
                                value={purchaseSearch}
                                onChange={(e) => setPurchaseSearch(e.target.value)}
                                placeholder="Search invoice #, product..."
                                className="input input-sm h-8 w-full pl-8 pr-7 bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                            {purchaseSearch && (
                                <button
                                    type="button"
                                    onClick={() => setPurchaseSearch("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {filteredPurchases.length === 0 ? (
                        <div className="p-10 text-center text-xs text-slate-400">
                            No purchase history found for this supplier.
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-200/80">
                            {filteredPurchases.map((pur) => {
                                const isExpanded = Boolean(expandedPurchases[pur._id]);
                                const pVars = Array.isArray(pur.variants) ? pur.variants : [];
                                const due = Number(pur.dueAmount) || 0;

                                return (
                                    <div key={pur._id} className="p-4 sm:px-5 hover:bg-slate-50/50">
                                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Link
                                                        href={`/purchase/${pur._id}`}
                                                        className="font-mono text-xs sm:text-sm font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                                                    >
                                                        <span>
                                                            #{pur.invoiceNo || String(pur._id).slice(-6).toUpperCase()}
                                                        </span>
                                                        <ExternalLink size={11} />
                                                    </Link>
                                                    <span className="text-xs font-bold text-slate-900">
                                                        {pur.productName || "Product"}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold capitalize">
                                                        {pur.condition || "new"}
                                                    </span>
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                            due <= 0
                                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                : "bg-rose-50 text-rose-700 border-rose-200"
                                                        }`}
                                                    >
                                                        {due <= 0 ? "Paid" : `Due ${fmt(due)}`}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                                    <span className="inline-flex items-center gap-1">
                                                        <Calendar size={12} />
                                                        {formatDateSafe(pur.purchaseDate || pur.createdAt)}
                                                    </span>
                                                    <span>•</span>
                                                    <span>
                                                        Qty: <strong className="text-slate-800">{pur.totalQuantity} Units</strong>
                                                    </span>
                                                    <span>•</span>
                                                    <span>
                                                        Variants: <strong className="text-slate-800">{pVars.length}</strong>
                                                    </span>
                                                    {Number(pur.warranty) > 0 && (
                                                        <>
                                                            <span>•</span>
                                                            <span>Warranty: {pur.warranty} mo</span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between md:justify-end gap-3">
                                                <div className="text-right font-mono">
                                                    <p className="text-sm font-black text-slate-900">
                                                        {fmt(pur.totalCost)}
                                                    </p>
                                                    <p className="text-[11px] text-emerald-600 font-semibold">
                                                        Paid: {fmt(pur.paidAmount)}
                                                    </p>
                                                </div>

                                                {due > 0 && !(pur.isExchange || pur.purchaseType === "exchange") && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setPayDueTarget({ mode: "purchase", purchase: pur })
                                                        }
                                                        className="btn btn-xs h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                    >
                                                        <CreditCard size={12} />
                                                        <span>Pay Due</span>
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => togglePurchaseExpand(pur._id)}
                                                    className="btn btn-xs h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-semibold gap-1 cursor-pointer"
                                                >
                                                    <span>{isExpanded ? "Hide Details" : "Full Details"}</span>
                                                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                                </button>
                                            </div>
                                        </div>

                                        {/* Expanded Full Purchase Details */}
                                        {isExpanded && (
                                            <div className="mt-3 pt-3 border-t border-slate-200 space-y-3 text-xs">
                                                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                                    <table className="table table-xs w-full">
                                                        <thead>
                                                            <tr className="bg-slate-50 text-slate-600">
                                                                <th>Variant</th>
                                                                <th>Barcode</th>
                                                                <th className="text-center">Qty</th>
                                                                <th className="text-right">Buy Price</th>
                                                                <th className="text-right">Retail</th>
                                                                <th className="text-right">MRP</th>
                                                                <th className="text-right">Line Total</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {pVars.map((v, vIdx) => (
                                                                <tr key={v.variantId || vIdx}>
                                                                    <td className="font-semibold text-slate-800">
                                                                        {v.title || "Standard"}
                                                                    </td>
                                                                    <td className="font-mono text-slate-600">
                                                                        {v.barcode || "—"}
                                                                    </td>
                                                                    <td className="text-center font-bold">
                                                                        {v.quantity}
                                                                    </td>
                                                                    <td className="text-right font-mono">
                                                                        {fmt(v.purchasePrice)}
                                                                    </td>
                                                                    <td className="text-right font-mono">
                                                                        {fmt(v.retailPrice)}
                                                                    </td>
                                                                    <td className="text-right font-mono">
                                                                        {fmt(v.mrp)}
                                                                    </td>
                                                                    <td className="text-right font-mono font-bold">
                                                                        {fmt(
                                                                            (Number(v.quantity) || 0) *
                                                                                (Number(v.purchasePrice) || 0)
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                                                    <div>
                                                        Subtotal: <strong>{fmt(pur.subtotal)}</strong>
                                                        {Number(pur.shippingCost) > 0 && (
                                                            <span> • Shipping: {fmt(pur.shippingCost)}</span>
                                                        )}
                                                        {Number(pur.extraCost) > 0 && (
                                                            <span> • Extra: {fmt(pur.extraCost)}</span>
                                                        )}
                                                        {" • "}Method: <strong>{pur.paymentMethod || "Cash"}</strong>
                                                    </div>
                                                    <Link
                                                        href={`/purchase/${pur._id}`}
                                                        className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                                                    >
                                                        <span>Open Full Purchase Page</span>
                                                        <ExternalLink size={11} />
                                                    </Link>
                                                </div>

                                                {Array.isArray(pur.payments) && pur.payments.length > 0 && (
                                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                                                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                                            Payment Installments ({pur.payments.length})
                                                        </p>
                                                        <div className="divide-y divide-slate-200/70">
                                                            {pur.payments.map((pay, pIdx) => (
                                                                <div
                                                                    key={`${pay.paymentId || pIdx}-${pIdx}`}
                                                                    className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                                                >
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <span className="font-mono font-bold text-slate-700">
                                                                            {pay.paymentId || `PAY-${pIdx + 1}`}
                                                                        </span>
                                                                        <span className="text-slate-500">
                                                                            {formatDateSafe(pay.date)}
                                                                        </span>
                                                                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium">
                                                                            {pay.method || "Cash"}
                                                                        </span>
                                                                        {pay.note && (
                                                                            <span className="text-slate-500">
                                                                                • {pay.note}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                                                                        {fmt(pay.amount)}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {/* SECTION 4: Supplier Payment History */}
            {((activeSectionTab === "all" && paymentHistory.length > 0) ||
                activeSectionTab === "payments") && (
                <section className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                                <Wallet size={16} />
                            </div>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                                    Payment History
                                </h2>
                                <p className="text-xs text-slate-500">
                                    {filteredPaymentHistory.length} voucher{" "}
                                    {filteredPaymentHistory.length === 1 ? "entry" : "entries"} •
                                    Total Paid: <strong className="text-emerald-700">{fmt(stats.totalPaid)}</strong>
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex items-center bg-slate-100 rounded-xl p-1 gap-1">
                                {[
                                    { id: "all", label: "All" },
                                    { id: "due_payments", label: "Due Payments" },
                                    { id: "initial_purchase_payment", label: "Initial" },
                                ].map((f) => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setPaymentTypeFilter(f.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                                            paymentTypeFilter === f.id
                                                ? "bg-white text-slate-900 shadow-2xs"
                                                : "text-slate-500 hover:text-slate-700"
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>

                            {stats.totalDue > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setPayDueTarget({ mode: "supplier" })}
                                    className="btn btn-xs h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1.5 cursor-pointer"
                                >
                                    <CreditCard size={13} />
                                    Pay Due ({fmt(stats.totalDue)})
                                </button>
                            )}
                        </div>
                    </div>

                    {filteredPaymentHistory.length === 0 ? (
                        <div className="p-10 text-center text-xs text-slate-400">
                            No payment vouchers match the selected filter.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="table table-sm w-full text-xs">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase text-[11px]">
                                        <th>Voucher #</th>
                                        <th>Date</th>
                                        <th>Type</th>
                                        <th>Invoices</th>
                                        <th>Method</th>
                                        <th>
                                            <InfoTooltip text="This supplier's total unpaid balance immediately before and after this payment.">
                                                Due Snapshot
                                            </InfoTooltip>
                                        </th>
                                        <th>Recorded By</th>
                                        <th className="text-right">Amount</th>
                                        <th className="text-right">Voucher</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredPaymentHistory.map((voucher, idx) => {
                                        const vKey = String(voucher._id || voucher.voucherNo || idx);
                                        const allocs = Array.isArray(voucher.allocations) ? voucher.allocations : [];
                                        const isMulti = allocs.length > 1;
                                        const isExpanded = Boolean(expandedVouchers[vKey]);
                                        const typeMeta = getPaymentTypeMeta(voucher.type);
                                        const hasDueSnap =
                                            voucher.supplierDueBefore !== undefined &&
                                            voucher.supplierDueBefore !== null &&
                                            voucher.supplierDueAfter !== undefined &&
                                            voucher.supplierDueAfter !== null;

                                        return (
                                            <React.Fragment key={vKey}>
                                                <tr className="hover:bg-slate-50/70 transition-colors">
                                                    <td className="font-mono font-bold text-slate-800 whitespace-nowrap">
                                                        <div>{voucher.voucherNo || `PAY-${idx + 1}`}</div>
                                                        {voucher.note && (
                                                            <div className="font-sans font-normal text-[10px] text-slate-400 truncate max-w-[160px]" title={voucher.note}>
                                                                {voucher.note}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="font-mono text-slate-600 whitespace-nowrap">
                                                        {formatDateSafe(voucher.paymentDate || voucher.createdAt)}
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${typeMeta.cls}`}>
                                                            {typeMeta.label}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {allocs.length === 0 ? (
                                                            <span className="text-slate-400">—</span>
                                                        ) : isMulti ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleVoucherExpand(vKey)}
                                                                className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold cursor-pointer"
                                                            >
                                                                <span>{allocs.length} Invoices</span>
                                                                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                            </button>
                                                        ) : (
                                                            <div className="space-y-0.5">
                                                                <Link
                                                                    href={`/purchase/${allocs[0].purchaseId}`}
                                                                    className="font-mono font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                                                                >
                                                                    <span>
                                                                        #{allocs[0].invoiceNo || String(allocs[0].purchaseId || "").slice(-6).toUpperCase()}
                                                                    </span>
                                                                    <ExternalLink size={10} />
                                                                </Link>
                                                                {allocs[0].productName && (
                                                                    <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                                                                        {allocs[0].productName}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                                                            {voucher.paymentMethod || "Cash"}
                                                        </span>
                                                    </td>
                                                    <td className="font-mono whitespace-nowrap tabular-nums">
                                                        {hasDueSnap ? (
                                                            <span className="text-[11px] text-slate-600">
                                                                {fmt(voucher.supplierDueBefore)} →{" "}
                                                                <strong className={Number(voucher.supplierDueAfter) === 0 ? "text-emerald-700" : "text-rose-600"}>
                                                                    {fmt(voucher.supplierDueAfter)}
                                                                </strong>
                                                            </span>
                                                        ) : allocs[0]?.dueAfter !== undefined && allocs[0]?.dueAfter !== null ? (
                                                            <span className="text-[11px] text-slate-500">
                                                                Inv. Rem: {fmt(allocs[0].dueAfter)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="text-slate-600 whitespace-nowrap">
                                                        {voucher.paidBy?.name || "System"}
                                                    </td>
                                                    <td className="text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                                        {fmt(voucher.totalAmount)}
                                                    </td>
                                                    <td className="text-right whitespace-nowrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedVoucher(voucher)}
                                                            className="btn btn-xs h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-semibold gap-1 cursor-pointer"
                                                        >
                                                            <Printer size={11} />
                                                            <span>Voucher</span>
                                                        </button>
                                                    </td>
                                                </tr>
                                                {isMulti && isExpanded && (
                                                    <tr className="bg-slate-50/70">
                                                        <td colSpan={9} className="px-6 py-3">
                                                            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                                                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                                    FIFO Invoice Breakdown
                                                                </div>
                                                                <div className="divide-y divide-slate-100">
                                                                    {allocs.map((a, aIdx) => (
                                                                        <div
                                                                            key={`${a.purchaseId || aIdx}-${a.paymentId || aIdx}`}
                                                                            className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                                                        >
                                                                            <div className="flex items-center gap-2">
                                                                                <Link
                                                                                    href={`/purchase/${a.purchaseId}`}
                                                                                    className="font-mono font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                                                                                >
                                                                                    <span>#{a.invoiceNo || String(a.purchaseId || "").slice(-6).toUpperCase()}</span>
                                                                                    <ExternalLink size={10} />
                                                                                </Link>
                                                                                <span className="text-slate-600">{a.productName || "Product"}</span>
                                                                                {a.paymentId && (
                                                                                    <span className="font-mono text-[10px] text-slate-400">({a.paymentId})</span>
                                                                                )}
                                                                            </div>
                                                                            <div className="font-mono tabular-nums flex items-center gap-3">
                                                                                <span className="font-bold text-emerald-700">Paid: {fmt(a.amountPaid)}</span>
                                                                                {a.dueAfter !== undefined && a.dueAfter !== null && (
                                                                                    <span className="text-slate-500">
                                                                                        {Number(a.dueAfter) === 0 ? "Cleared" : `Left: ${fmt(a.dueAfter)}`}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* Edit Supplier Modal */}
            {isEditOpen && (
                <EditSupplier
                    supplier={supplier}
                    isOpen={isEditOpen}
                    onClose={() => setIsEditOpen(false)}
                    refetch={refetch}
                />
            )}

            {/* Send to Supplier Modal (Step 2) */}
            <SendToSupplierModal
                key={
                    sendModalTarget
                        ? `sup-send-${sendModalTarget.initialRecord?._id || sendModalTarget.initialRecords?.[0]?._id || supplier._id}`
                        : "sup-send-closed"
                }
                isOpen={Boolean(sendModalTarget)}
                onClose={() => setSendModalTarget(null)}
                initialRecord={sendModalTarget?.initialRecord || null}
                initialRecords={sendModalTarget?.initialRecords || null}
                defaultSupplierId={sendModalTarget?.defaultSupplierId || supplier._id}
                onSent={() => refetch()}
            />

            {/* Settle Pending Supplier Return Modal */}
            <SettleSupplierReturnModal
                key={
                    settleModalTarget
                        ? Array.isArray(settleModalTarget)
                            ? `sup-multi-${settleModalTarget[0]?._id}`
                            : `sup-single-${settleModalTarget._id}`
                        : "sup-closed"
                }
                isOpen={Boolean(settleModalTarget)}
                onClose={() => setSettleModalTarget(null)}
                returnRecord={Array.isArray(settleModalTarget) ? null : settleModalTarget}
                returnRecords={Array.isArray(settleModalTarget) ? settleModalTarget : null}
                onSettled={() => refetch()}
            />

            {/* Pay Supplier Due Modal */}
            <PaySupplierDueModal
                key={
                    payDueTarget
                        ? payDueTarget.mode === "purchase"
                            ? `sup-pay-pur-${payDueTarget.purchase?._id}-${payDueTarget.purchase?.updatedAt || ""}`
                            : `sup-pay-all-${supplier._id}-${stats.totalDue}`
                        : "sup-pay-closed"
                }
                isOpen={Boolean(payDueTarget)}
                purchase={payDueTarget?.mode === "purchase" ? payDueTarget.purchase : null}
                supplier={supplier}
                unpaidPurchases={payDueTarget?.mode === "supplier" ? purchases : null}
                onClose={() => setPayDueTarget(null)}
                onPaid={handleDuePaid}
            />

            {/* Printable Payment Voucher Modal */}
            <SupplierPaymentVoucherModal
                key={selectedVoucher?.voucherNo || selectedVoucher?._id || "voucher-closed"}
                isOpen={Boolean(selectedVoucher)}
                voucher={selectedVoucher}
                onClose={() => setSelectedVoucher(null)}
            />
        </div>
    );
}
