"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { format } from "date-fns";
import toast from "react-hot-toast";
import showSwal from "@/utils/showSwal";
import {
    Barcode,
    Building2,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    ExternalLink,
    Eye,
    Filter,
    PackageCheck,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    ShieldAlert,
    ShoppingCart,
    Smartphone,
    Trash2,
    Truck,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import ActionDropdown from "@/Components/ActionDropdown";
import ReturnStatusBadge from "@/Components/Returns/ReturnStatusBadge";
import SendToSupplierModal from "@/Components/Modals/SendToSupplierModal";
import SettleSupplierReturnModal from "@/Components/Modals/SettleSupplierReturnModal";
import InfoTooltip from "@/Components/InfoTooltip";

const STATUS_TABS = [
    { id: "all", label: "All Returns" },
    { id: "pending_supplier_return", label: "Pending Send (In Shop)" },
    { id: "sent_to_supplier", label: "Sent to Supplier" },
    { id: "damaged_loss", label: "Damaged (Non-Returnable)" },
    { id: "settled_with_supplier", label: "Settled with Supplier" },
    { id: "restocked", label: "Restocked to Inventory" },
];

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDateTime = (d) => {
    if (!d) return "—";
    try {
        return format(new Date(d), "dd MMM yyyy, hh:mm a");
    } catch {
        return String(d);
    }
};

export default function ReturnsPage() {
    const queryClient = useQueryClient();
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const debounceRef = useRef(null);

    const [statusFilter, setStatusFilter] = useState("all");
    const [actionFilter, setActionFilter] = useState("all");
    const [supplierFilter, setSupplierFilter] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [sendTarget, setSendTarget] = useState(null);
    const [settleTarget, setSettleTarget] = useState(null);
    const limit = 15;

    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            setDebouncedSearch(val);
            setCurrentPage(1);
        }, 350);
    };

    const { data: suppliers = [] } = useQuery({
        queryKey: ["suppliersName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        },
    });

    const queryString = useMemo(() => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (actionFilter !== "all") params.set("customerAction", actionFilter);
        if (supplierFilter !== "all") params.set("supplierId", supplierFilter);
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        params.set("page", currentPage);
        params.set("limit", limit);
        return params.toString();
    }, [
        debouncedSearch,
        statusFilter,
        actionFilter,
        supplierFilter,
        startDate,
        endDate,
        currentPage,
    ]);

    const { data, isLoading, refetch } = useQuery({
        queryKey: ["returns-list", queryString],
        queryFn: async () => {
            const { data: res } = await axiosInstance.get(`/returns?${queryString}`);
            return res;
        },
        placeholderData: keepPreviousData,
    });

    const returns = data?.returns || [];
    const stats = data?.filteredStats || {
        totalRecords: 0,
        totalUnits: 0,
        totalCashRefunded: 0,
        totalReturnCredit: 0,
        pendingSupplierUnits: 0,
        pendingSupplierCostValue: 0,
        sentToSupplierUnits: 0,
        sentToSupplierCostValue: 0,
        totalSendingCost: 0,
        damagedLossUnits: 0,
        damagedLossCostValue: 0,
        restockedUnits: 0,
        settledSupplierUnits: 0,
        replacedToCustomerUnits: 0,
    };
    const pagination = data?.pagination || {
        totalCount: 0,
        totalPages: 1,
        currentPage: 1,
        limit,
    };

    const isFiltered = Boolean(
        debouncedSearch ||
            statusFilter !== "all" ||
            actionFilter !== "all" ||
            supplierFilter !== "all" ||
            startDate ||
            endDate
    );

    const resetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setStatusFilter("all");
        setActionFilter("all");
        setSupplierFilter("all");
        setStartDate("");
        setEndDate("");
        setCurrentPage(1);
    };

    const handleDeleteReturn = async (ret) => {
        if (ret.status === "settled_with_supplier") {
            await showSwal({
                title: "Cannot Delete Return",
                text: `Return ${ret.returnNo} has already been settled with the supplier and cannot be undone.`,
                icon: "warning",
                confirmButtonText: "OK",
                confirmButtonColor: "#2563eb",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        const result = await showSwal({
            title: `Delete & Undo Return ${ret.returnNo}?`,
            text: "This will reverse stock/IMEIs, restore the linked sale's due/refund values, and recalculate profit.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete & undo",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        });

        if (!result.isConfirmed) return;

        const toastId = toast.loading(`Undoing return ${ret.returnNo}...`);
        try {
            const { data: res } = await axiosInstance.delete(
                `/returns/${encodeURIComponent(ret._id || ret.returnNo)}`
            );
            if (res?.success === false) {
                throw new Error(res?.message || "Failed to delete return");
            }
            toast.success(res?.message || `Return ${ret.returnNo} deleted and reversed`, {
                id: toastId,
            });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] }),
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] }),
            ]);
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || "Failed to delete return",
                { id: toastId }
            );
        }
    };

    return (
        <div className="p-2 sm:p-4 lg:p-5 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-600 text-white shadow-sm shadow-amber-200">
                        <RotateCcw size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                            Returns &amp; Warranty Claims
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Track customer sale returns, product replacements, damaged stock, and pending supplier claims
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() =>
                            setSendTarget({
                                initialRecord: null,
                                defaultSupplierId: supplierFilter !== "all" ? supplierFilter : null,
                            })
                        }
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-xl gap-1.5 font-semibold cursor-pointer shadow-xs"
                    >
                        <Send size={14} /> Send to Supplier
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {/* 5 Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Returned Units
                    </span>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">
                        {stats.totalUnits} Units
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-1">
                        Across {stats.totalRecords} return records
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-rose-200 shadow-2xs">
                    <InfoTooltip text="Actual money paid back to customers. Total credit also includes amounts adjusted against unpaid customer dues.">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 inline-flex items-center gap-1">
                            <DollarSign size={12} /> Cash Refunded
                        </span>
                    </InfoTooltip>
                    <h3 className="text-2xl font-black text-rose-600 mt-1 tabular-nums">
                        {fmt(stats.totalCashRefunded)}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        Total credit: {fmt(stats.totalReturnCredit)}
                    </p>
                </div>

                <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-300 shadow-2xs">
                    <InfoTooltip text="Damaged returned units waiting in shop to be sent or currently with their supplier awaiting take-back/settlement.">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 inline-flex items-center gap-1">
                            <Truck size={13} /> Supplier Claims
                        </span>
                    </InfoTooltip>
                    <h3 className="text-2xl font-black text-amber-900 mt-1">
                        {(Number(stats.pendingSupplierUnits) || 0) + (Number(stats.sentToSupplierUnits) || 0)} Units
                    </h3>
                    <p className="text-[11px] text-amber-800 font-semibold mt-1 tabular-nums">
                        In shop: {stats.pendingSupplierUnits || 0} • Sent: {stats.sentToSupplierUnits || 0}
                    </p>
                    <p className="text-[10px] text-amber-700 mt-0.5 tabular-nums">
                        Claim: {fmt((Number(stats.pendingSupplierCostValue) || 0) + (Number(stats.sentToSupplierCostValue) || 0))}
                        {Number(stats.totalSendingCost) > 0 ? ` • Sending: ${fmt(stats.totalSendingCost)}` : ""}
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-2xs">
                    <InfoTooltip text="Defective returned units written off as shop loss (not claimable from the supplier).">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-500 inline-flex items-center gap-1">
                            <ShieldAlert size={13} /> Damaged Loss
                        </span>
                    </InfoTooltip>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">
                        {stats.damagedLossUnits} Units
                    </h3>
                    <p className="text-[11px] text-rose-600 font-semibold mt-1 tabular-nums">
                        Loss cost: {fmt(stats.damagedLossCostValue)}
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-2xs">
                    <InfoTooltip text="Good returned units put back into sellable stock plus damaged units already settled by suppliers.">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 inline-flex items-center gap-1">
                            <PackageCheck size={13} /> Restocked / Settled
                        </span>
                    </InfoTooltip>
                    <h3 className="text-2xl font-black text-emerald-700 mt-1">
                        {stats.restockedUnits + stats.settledSupplierUnits} Units
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-1">
                        Replaced to customer: {stats.replacedToCustomerUnits}
                    </p>
                </div>
            </div>

            {/* Filter & Returns Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                {/* Filter Toolbar */}
                <div className="p-4 space-y-3.5 border-b border-slate-200">
                    {/* Status Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {STATUS_TABS.map((tab) => {
                                const active = statusFilter === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter(tab.id);
                                            setCurrentPage(1);
                                        }}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                            active
                                                ? "bg-blue-600 text-white shadow-xs"
                                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        {isFiltered && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                                <RotateCcw size={12} /> Clear Filters
                            </button>
                        )}
                    </div>

                    {/* Search + Dropdowns */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-3 border-t border-slate-100">
                        <div className="lg:col-span-5 relative">
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="text"
                                value={searchInput}
                                onChange={handleSearchChange}
                                placeholder="Search Return #, Sale #, Product, IMEI, Barcode, Customer..."
                                className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchInput("");
                                        setDebouncedSearch("");
                                        setCurrentPage(1);
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        <div className="lg:col-span-2">
                            <select
                                value={actionFilter}
                                onChange={(e) => {
                                    setActionFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-medium"
                            >
                                <option value="all">All Actions</option>
                                <option value="refund">Refunded Money</option>
                                <option value="replace">Replaced Product</option>
                            </select>
                        </div>

                        <div className="lg:col-span-3">
                            <select
                                value={supplierFilter}
                                onChange={(e) => {
                                    setSupplierFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-medium"
                            >
                                <option value="all">All Suppliers</option>
                                {suppliers.map((s) => (
                                    <option key={s._id} value={s._id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="lg:col-span-1">
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setCurrentPage(1);
                                }}
                                title="From Date"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                        </div>

                        <div className="lg:col-span-1">
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setCurrentPage(1);
                                }}
                                title="To Date"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                        </div>
                    </div>
                </div>

                {/* Returns Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm w-full text-xs">
                        <thead>
                            <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase text-[11px]">
                                <th>Return # &amp; Date</th>
                                <th>Invoice / Source</th>
                                <th>Product &amp; Variant</th>
                                <th>IMEI / Barcode</th>
                                <th className="text-center">Qty</th>
                                <th>
                                    <InfoTooltip text="How the customer was compensated: cash refund, due balance reduction, or replacement item.">
                                        Customer Settlement
                                    </InfoTooltip>
                                </th>
                                <th>Supplier</th>
                                <th>Condition Status</th>
                                <th>Reason</th>
                                <th className="text-center w-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={10} className="py-16 text-center text-slate-400">
                                        <span className="loading loading-spinner loading-md text-blue-600" />
                                    </td>
                                </tr>
                            ) : returns.length === 0 ? (
                                <tr>
                                    <td colSpan={10} className="py-14 text-center text-slate-400">
                                        No return records found.
                                    </td>
                                </tr>
                            ) : (
                                returns.map((ret) => {
                                    const imeis = Array.isArray(ret.imeis) ? ret.imeis : [];
                                    const isPendingSend = ret.status === "pending_supplier_return";
                                    const isSentToSupplier = ret.status === "sent_to_supplier";
                                    const sendingCost = Number(ret.sendingCost) || 0;
                                    const takeBackHref = ret.productIdStr
                                        ? `/new-purchase?productId=${encodeURIComponent(ret.productIdStr)}${
                                              ret.supplierIdStr
                                                  ? `&supplierId=${encodeURIComponent(ret.supplierIdStr)}`
                                                  : ""
                                          }`
                                        : "/new-purchase";

                                    return (
                                        <tr
                                            key={ret._id || ret.returnNo}
                                            className={`hover:bg-slate-50/70 transition-colors ${
                                                isPendingSend
                                                    ? "bg-amber-50/25"
                                                    : isSentToSupplier
                                                      ? "bg-indigo-50/25"
                                                      : ""
                                            }`}
                                        >
                                            <td>
                                                <div className="font-mono font-bold text-slate-900">
                                                    {ret.returnNo}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {formatDateTime(ret.returnDate || ret.createdAt)}
                                                </div>
                                            </td>
                                            <td>
                                                {ret.saleIdStr ? (
                                                    <>
                                                        <Link
                                                            href={`/sales-report/${ret.saleIdStr}`}
                                                            className="font-mono font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                                                        >
                                                            <span>#{ret.invoiceNo || "Sale"}</span>
                                                            <ExternalLink size={10} />
                                                        </Link>
                                                        <div className="text-[11px] text-slate-500">
                                                            {ret.customer?.name || "Walk-In"}
                                                        </div>
                                                    </>
                                                ) : ret.sourceType === "purchase_warranty" && ret.purchaseIdStr ? (
                                                    <>
                                                        <Link
                                                            href={`/purchase/${ret.purchaseIdStr}`}
                                                            className="font-mono font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                                                        >
                                                            <span>{ret.purchaseInvoiceNo ? `#${ret.purchaseInvoiceNo}` : "Purchase"}</span>
                                                            <ExternalLink size={10} />
                                                        </Link>
                                                        <div className="text-[10px] font-semibold text-indigo-700">
                                                            Pre-Sale Stock
                                                        </div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="font-mono">
                                                            {ret.invoiceNo || "—"}
                                                        </span>
                                                        <div className="text-[11px] text-slate-500">
                                                            {ret.customer?.name || "Walk-In"}
                                                        </div>
                                                    </>
                                                )}
                                            </td>
                                            <td>
                                                {ret.productIdStr ? (
                                                    <Link
                                                        href={`/product/${ret.productIdStr}`}
                                                        className="font-bold text-slate-900 hover:text-blue-600"
                                                    >
                                                        {ret.productName}
                                                    </Link>
                                                ) : (
                                                    <span className="font-bold text-slate-900">
                                                        {ret.productName}
                                                    </span>
                                                )}
                                                <div className="text-[11px] text-slate-500">
                                                    {ret.variantTitle || "Standard"}
                                                </div>
                                            </td>
                                            <td>
                                                {imeis.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1 max-w-[180px]">
                                                        {imeis.map((im, idx) => (
                                                            <span
                                                                key={im.imei1 || idx}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold"
                                                            >
                                                                <Smartphone size={10} />
                                                                {im.imei1}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                                                        <Barcode size={12} />
                                                        {ret.barcode || "—"}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="text-center font-bold text-slate-800">
                                                {ret.quantity}
                                            </td>
                                            <td>
                                                {ret.sourceType === "purchase_warranty" ? (
                                                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[11px]">
                                                        Pre-Sale Claim
                                                    </span>
                                                ) : ret.customerAction === "replace" ? (
                                                    <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200 font-semibold text-[11px]">
                                                        Replaced Unit
                                                    </span>
                                                ) : (
                                                    <div>
                                                        <span className="font-mono font-bold text-rose-600">
                                                            {fmt(ret.cashRefunded)} Cash
                                                        </span>
                                                        {Number(ret.dueAdjusted) > 0 && (
                                                            <div className="text-[10px] text-blue-600">
                                                                +{fmt(ret.dueAdjusted)} due cleared
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                {ret.supplierIdStr ? (
                                                    <Link
                                                        href={`/supplier/${ret.supplierIdStr}`}
                                                        className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-blue-600"
                                                    >
                                                        <Building2 size={12} className="text-slate-400" />
                                                        <span>{ret.supplierName || "Supplier"}</span>
                                                    </Link>
                                                ) : (
                                                    <span className="text-slate-500">
                                                        {ret.supplierName || "—"}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="space-y-1">
                                                    <ReturnStatusBadge
                                                        status={ret.status}
                                                        resolutionType={
                                                            ret.supplierResolution?.resolutionType
                                                        }
                                                    />
                                                    {sendingCost > 0 && (
                                                        <div className="text-[10px] font-semibold text-amber-800">
                                                            Sending Cost: {fmt(sendingCost)}
                                                        </div>
                                                    )}
                                                    {ret.supplierDispatch?.dispatchNo && (
                                                        <div className="font-mono text-[10px] text-indigo-600">
                                                            {ret.supplierDispatch.dispatchNo}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="max-w-[180px]">
                                                <span
                                                    className="line-clamp-2 text-slate-600"
                                                    title={ret.reason}
                                                >
                                                    {ret.reason || "—"}
                                                </span>
                                            </td>
                                            <td className="text-center">
                                                <ActionDropdown>
                                                    {isPendingSend && (
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setSendTarget({
                                                                        initialRecord: ret,
                                                                        defaultSupplierId: ret.supplierIdStr || null,
                                                                    })
                                                                }
                                                                className="flex items-center gap-2 py-2 w-full text-indigo-700 hover:bg-indigo-50 rounded-lg cursor-pointer text-left font-semibold"
                                                            >
                                                                <Send size={15} /> Send to Supplier
                                                            </button>
                                                        </li>
                                                    )}
                                                    {isSentToSupplier && (
                                                        <>
                                                            <li>
                                                                <Link
                                                                    href={takeBackHref}
                                                                    className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg font-semibold"
                                                                >
                                                                    <ShoppingCart size={15} /> Take Back (Purchase)
                                                                </Link>
                                                            </li>
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSettleTarget(ret)}
                                                                    className="flex items-center gap-2 py-2 w-full text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer text-left font-semibold"
                                                                >
                                                                    <RotateCcw size={15} /> Refund / Refused
                                                                </button>
                                                            </li>
                                                        </>
                                                    )}
                                                    {ret.saleIdStr && (
                                                        <li>
                                                            <Link
                                                                href={`/sales-report/${ret.saleIdStr}`}
                                                                className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg"
                                                            >
                                                                <Eye size={15} /> View Sale Invoice
                                                            </Link>
                                                        </li>
                                                    )}
                                                    {ret.sourceType === "purchase_warranty" && ret.purchaseIdStr && (
                                                        <li>
                                                            <Link
                                                                href={`/purchase/${ret.purchaseIdStr}`}
                                                                className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg"
                                                            >
                                                                <Eye size={15} /> View Purchase Invoice
                                                            </Link>
                                                        </li>
                                                    )}
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteReturn(ret)}
                                                            className={`flex items-center gap-2 py-2 w-full rounded-lg cursor-pointer text-left ${
                                                                ret.status === "settled_with_supplier"
                                                                    ? "text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                                                                    : "text-rose-600 hover:bg-rose-50"
                                                            }`}
                                                        >
                                                            <Trash2 size={15} /> Delete
                                                        </button>
                                                    </li>
                                                </ActionDropdown>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                    <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                            Page <strong>{pagination.currentPage}</strong> of{" "}
                            <strong>{pagination.totalPages}</strong> ({pagination.totalCount}{" "}
                            records)
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={!pagination.hasPrevPage}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="btn btn-xs h-7 px-2.5 bg-white border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronLeft size={14} /> Prev
                            </button>
                            <button
                                type="button"
                                disabled={!pagination.hasNextPage}
                                onClick={() =>
                                    setCurrentPage((p) =>
                                        Math.min(pagination.totalPages, p + 1)
                                    )
                                }
                                className="btn btn-xs h-7 px-2.5 bg-white border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                                Next <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <SendToSupplierModal
                key={
                    sendTarget
                        ? `ret-send-${sendTarget.initialRecord?._id || sendTarget.defaultSupplierId || "batch"}`
                        : "ret-send-closed"
                }
                isOpen={Boolean(sendTarget)}
                onClose={() => setSendTarget(null)}
                initialRecord={sendTarget?.initialRecord || null}
                defaultSupplierId={sendTarget?.defaultSupplierId || null}
                onSent={() => refetch()}
            />

            <SettleSupplierReturnModal
                key={settleTarget ? `ret-page-${settleTarget._id}` : "ret-page-closed"}
                isOpen={Boolean(settleTarget)}
                onClose={() => setSettleTarget(null)}
                returnRecord={settleTarget}
                onSettled={() => refetch()}
            />
        </div>
    );
}
