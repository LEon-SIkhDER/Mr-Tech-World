"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
    ArrowLeft,
    Calendar,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    CreditCard,
    ExternalLink,
    Printer,
    Receipt,
    RefreshCw,
    RotateCcw,
    Search,
    Users,
    Wallet,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import { getDhakaPresetRange } from "@/utils/dhakaDate";
import SupplierPaymentVoucherModal, {
    getPaymentTypeMeta,
} from "@/Components/Modals/SupplierPaymentVoucherModal";
import InfoTooltip from "@/Components/InfoTooltip";

const DATE_PRESETS = [
    { id: "all", label: "All Time" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "last7days", label: "Last 7 Days" },
    { id: "last30days", label: "Last 30 Days" },
    { id: "thisMonth", label: "This Month" },
    { id: "lastMonth", label: "Last Month" },
    { id: "thisYear", label: "This Year" },
];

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

const TYPE_OPTIONS = [
    { value: "all", label: "All Payment Types" },
    { value: "due_payments", label: "Due Settlements Only" },
    { value: "due_payment_single", label: "Single Invoice Due" },
    { value: "due_payment_fifo", label: "FIFO Lump-Sum" },
    { value: "initial_purchase_payment", label: "Initial Purchase Payment" },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const fmt = (val) => {
    const num = Number(val) || 0;
    return `৳${num.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDateSafe = (val, pattern = "dd MMM yyyy") => {
    if (!val) return "—";
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return String(val);
        return format(dt, pattern);
    } catch {
        return String(val);
    }
};

export default function SupplierPaymentsPage() {
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const debounceTimer = useRef(null);

    const [datePreset, setDatePreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedSupplier, setSelectedSupplier] = useState("all");
    const [selectedMethod, setSelectedMethod] = useState("all");
    const [selectedType, setSelectedType] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(20);

    const [expandedVouchers, setExpandedVouchers] = useState({});
    const [selectedVoucher, setSelectedVoucher] = useState(null);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(val);
            setCurrentPage(1);
        }, 350);
    };

    const clearSearch = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setCurrentPage(1);
    };

    useEffect(() => {
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, []);

    const handleDatePresetChange = (presetId) => {
        setDatePreset(presetId);
        setCurrentPage(1);
        const range = getDhakaPresetRange(presetId);
        if (range) {
            setStartDate(range.startDate);
            setEndDate(range.endDate);
        }
    };

    const { data: suppliers = [] } = useQuery({
        queryKey: ["suppliers-names-list"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        },
    });

    const queryParams = useMemo(() => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        if (selectedSupplier !== "all") params.set("supplierId", selectedSupplier);
        if (selectedMethod !== "all") params.set("paymentMethod", selectedMethod);
        if (selectedType !== "all") params.set("type", selectedType);
        params.set("page", String(currentPage));
        params.set("limit", String(limit));
        return params.toString();
    }, [
        debouncedSearch,
        startDate,
        endDate,
        selectedSupplier,
        selectedMethod,
        selectedType,
        currentPage,
        limit,
    ]);

    const {
        data: paymentsData,
        isLoading,
        isFetching,
        refetch,
    } = useQuery({
        queryKey: ["supplier-payments", queryParams],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/supplier-payments?${queryParams}`);
            return data;
        },
        placeholderData: keepPreviousData,
    });

    const payments = paymentsData?.payments || [];
    const filteredStats = paymentsData?.filteredStats || {
        totalVouchers: 0,
        totalAmount: 0,
        byMethod: [],
    };
    const overallStats = paymentsData?.overallStats || {
        totalVouchers: 0,
        totalAmount: 0,
        todayCount: 0,
        todayAmount: 0,
    };
    const pagination = paymentsData?.pagination || {
        totalCount: 0,
        totalPages: 1,
        currentPage: 1,
        limit: 20,
        hasNextPage: false,
        hasPrevPage: false,
    };

    const isFiltered = Boolean(
        debouncedSearch ||
            startDate ||
            endDate ||
            selectedSupplier !== "all" ||
            selectedMethod !== "all" ||
            selectedType !== "all"
    );

    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setDatePreset("all");
        setStartDate("");
        setEndDate("");
        setSelectedSupplier("all");
        setSelectedMethod("all");
        setSelectedType("all");
        setCurrentPage(1);
    };

    const toggleExpand = (vKey) => {
        setExpandedVouchers((prev) => ({ ...prev, [vKey]: !prev[vKey] }));
    };

    const topMethod = filteredStats.byMethod?.[0] || null;

    return (
        <div className="space-y-6 p-4">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <nav className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                        <Link
                            href="/supplier"
                            className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-blue-600"
                        >
                            <ArrowLeft size={13} /> Suppliers
                        </Link>
                        <span>/</span>
                        <span className="font-bold text-slate-800">Payment History</span>
                    </nav>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">
                        Supplier Payment History
                    </h1>
                    <p className="text-sm text-base-content/60 mt-1">
                        Complete voucher ledger for all supplier payouts, FIFO settlements, and purchase payments
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="btn btn-sm h-9 px-3.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
                        <span>Refresh</span>
                    </button>
                    <Link
                        href="/supplier"
                        className="btn btn-sm h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl font-semibold text-xs gap-1.5"
                    >
                        <Users size={14} />
                        <span>All Suppliers</span>
                    </Link>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {isFiltered ? "Filtered Paid Out" : "Total Paid Out"}
                        </p>
                        <p className="text-xl font-black text-emerald-700 mt-1 font-mono tabular-nums">
                            {fmt(isFiltered ? filteredStats.totalAmount : overallStats.totalAmount)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Lifetime: {fmt(overallStats.totalAmount)}
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        <Wallet size={19} />
                    </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Today&apos;s Payouts
                        </p>
                        <p className="text-xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                            {fmt(overallStats.todayAmount)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {overallStats.todayCount} {overallStats.todayCount === 1 ? "voucher" : "vouchers"} today
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                        <Calendar size={19} />
                    </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {isFiltered ? "Matching Vouchers" : "Total Vouchers"}
                        </p>
                        <p className="text-xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                            {isFiltered ? filteredStats.totalVouchers : overallStats.totalVouchers}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Lifetime: {overallStats.totalVouchers} recorded
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                        <Receipt size={19} />
                    </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Top Method
                        </p>
                        <p className="text-lg font-extrabold text-slate-900 mt-1 truncate">
                            {topMethod ? topMethod.method : "—"}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                            {topMethod ? `${fmt(topMethod.totalAmount)} (${topMethod.count})` : "No data"}
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                        <CreditCard size={19} />
                    </div>
                </div>
            </div>

            {/* Unified Filters & Vouchers Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                {/* Compact Filters & Search Toolbar */}
                <div className="p-3.5 sm:p-4 border-b border-slate-200 space-y-2.5">
                    {/* Date Presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                        {DATE_PRESETS.map((preset) => (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleDatePresetChange(preset.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    datePreset === preset.id
                                        ? "bg-blue-600 text-white shadow-2xs"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {/* Search & Selectors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                        <div className="relative lg:col-span-2">
                            <input
                                type="text"
                                value={searchInput}
                                onChange={handleSearchChange}
                                placeholder="Search voucher #, invoice #, supplier, note..."
                                className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 border-slate-300 rounded-xl text-xs"
                            />
                            <Search
                                size={14}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    onClick={clearSearch}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>

                        <select
                            value={selectedSupplier}
                            onChange={(e) => {
                                setSelectedSupplier(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs"
                        >
                            <option value="all">All Suppliers</option>
                            {suppliers.map((s) => (
                                <option key={s._id} value={s._id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={selectedType}
                            onChange={(e) => {
                                setSelectedType(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs"
                        >
                            {TYPE_OPTIONS.map((t) => (
                                <option key={t.value} value={t.value}>
                                    {t.label}
                                </option>
                            ))}
                        </select>

                        <select
                            value={selectedMethod}
                            onChange={(e) => {
                                setSelectedMethod(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs"
                        >
                            <option value="all">All Methods</option>
                            {PAYMENT_METHODS.map((m) => (
                                <option key={m} value={m}>
                                    {m}
                                </option>
                            ))}
                        </select>

                        <div className="flex items-center gap-1.5">
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setDatePreset("custom");
                                    setCurrentPage(1);
                                }}
                                title="Start date"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-[11px]"
                            />
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setDatePreset("custom");
                                    setCurrentPage(1);
                                }}
                                title="End date"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-[11px]"
                            />
                        </div>
                    </div>

                    {isFiltered && (
                        <div className="flex items-center justify-between pt-0.5 text-xs">
                            <span className="text-slate-500">
                                Showing <strong className="text-slate-800">{pagination.totalCount}</strong> matching vouchers
                            </span>
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="inline-flex items-center gap-1 text-rose-600 hover:underline font-semibold cursor-pointer"
                            >
                                <RotateCcw size={12} />
                                Reset Filters
                            </button>
                        </div>
                    )}
                </div>

                {/* Vouchers Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm w-full text-xs">
                        <thead>
                            <tr className="bg-slate-50/90 text-slate-600 border-b border-slate-200 uppercase text-[11px] font-semibold tracking-wider whitespace-nowrap">
                                <th className="py-2.5 px-3">Voucher #</th>
                                <th className="py-2.5 px-3">Date</th>
                                <th className="py-2.5 px-3">Supplier</th>
                                <th className="py-2.5 px-3">Type</th>
                                <th className="py-2.5 px-3">Invoices</th>
                                <th className="py-2.5 px-3">Method</th>
                                <th className="py-2.5 px-3">
                                    <InfoTooltip text="Supplier's total unpaid balance immediately before and after this payment voucher.">
                                        Due Snapshot
                                    </InfoTooltip>
                                </th>
                                <th className="py-2.5 px-3">Recorded By</th>
                                <th className="py-2.5 px-3 text-right">Amount</th>
                                <th className="py-2.5 px-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={10} className="text-center py-16 text-slate-400">
                                        <span className="loading loading-spinner loading-md text-blue-600" />
                                        <p className="mt-2">Loading payment vouchers...</p>
                                    </td>
                                </tr>
                            ) : payments.length === 0 ? (
                                <tr>
                                    <td colSpan={10} className="text-center py-16 text-slate-400">
                                        <Receipt size={28} className="mx-auto text-slate-300 mb-2" />
                                        <p className="font-semibold text-slate-600">No supplier payment vouchers found</p>
                                        <p className="text-[11px] mt-0.5">
                                            {isFiltered
                                                ? "Try clearing your filters or selecting a wider date range."
                                                : "Vouchers are automatically recorded whenever you pay a supplier or make a purchase payment."}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                payments.map((voucher, idx) => {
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
                                                    <div>{voucher.voucherNo || "—"}</div>
                                                    {voucher.note && (
                                                        <div
                                                            className="font-sans font-normal text-[10px] text-slate-400 truncate max-w-[150px]"
                                                            title={voucher.note}
                                                        >
                                                            {voucher.note}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="font-mono text-slate-600 whitespace-nowrap">
                                                    <div>{formatDateSafe(voucher.paymentDate || voucher.createdAt)}</div>
                                                    <div className="text-[10px] text-slate-400">
                                                        {formatDateSafe(voucher.paymentDate || voucher.createdAt, "hh:mm a")}
                                                    </div>
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    {voucher.supplierId ? (
                                                        <Link
                                                            href={`/supplier/${voucher.supplierId}`}
                                                            className="font-bold text-slate-800 hover:text-blue-600 inline-flex items-center gap-1"
                                                        >
                                                            <span>{voucher.supplierName || "Supplier"}</span>
                                                            <ExternalLink size={10} />
                                                        </Link>
                                                    ) : (
                                                        <span className="font-bold text-slate-800">
                                                            {voucher.supplierName || "Supplier"}
                                                        </span>
                                                    )}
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
                                                            onClick={() => toggleExpand(vKey)}
                                                            className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold cursor-pointer"
                                                        >
                                                            <span>{allocs.length} Invoices</span>
                                                            {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                        </button>
                                                    ) : (
                                                        <div>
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
                                                                <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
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
                                                            <strong
                                                                className={
                                                                    Number(voucher.supplierDueAfter) === 0
                                                                        ? "text-emerald-700"
                                                                        : "text-rose-600"
                                                                }
                                                            >
                                                                {fmt(voucher.supplierDueAfter)}
                                                            </strong>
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
                                                        <span>Print</span>
                                                    </button>
                                                </td>
                                            </tr>

                                            {isMulti && isExpanded && (
                                                <tr className="bg-slate-50/70">
                                                    <td colSpan={10} className="px-6 py-3">
                                                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                                                            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                                FIFO Invoice Allocations ({allocs.length})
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
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {pagination.totalCount > 0 && (
                    <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                        <div className="whitespace-nowrap">
                            Showing{" "}
                            <span className="font-semibold text-slate-800">
                                {(pagination.currentPage - 1) * pagination.limit + 1}
                            </span>{" "}
                            to{" "}
                            <span className="font-semibold text-slate-800">
                                {Math.min(pagination.totalCount, pagination.currentPage * pagination.limit)}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-800">
                                {pagination.totalCount}
                            </span>{" "}
                            vouchers
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-slate-500">Rows:</span>
                                <select
                                    value={limit}
                                    onChange={(e) => {
                                        setLimit(Number(e.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="select select-xs w-auto min-w-[64px] bg-white border-slate-300 rounded-lg font-medium text-slate-700"
                                >
                                    {PAGE_SIZE_OPTIONS.map((sz) => (
                                        <option key={sz} value={sz}>
                                            {sz}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <span className="whitespace-nowrap text-slate-500">
                                Page <strong className="text-slate-800">{pagination.currentPage}</strong> of{" "}
                                <strong className="text-slate-800">{pagination.totalPages}</strong>
                            </span>

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={!pagination.hasPrevPage}
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    className="btn btn-xs h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Prev</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={!pagination.hasNextPage}
                                    onClick={() => setCurrentPage((p) => p + 1)}
                                    className="btn btn-xs h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                                >
                                    <span>Next</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <SupplierPaymentVoucherModal
                key={selectedVoucher?.voucherNo || selectedVoucher?._id || "voucher-closed"}
                isOpen={Boolean(selectedVoucher)}
                voucher={selectedVoucher}
                onClose={() => setSelectedVoucher(null)}
            />
        </div>
    );
}
