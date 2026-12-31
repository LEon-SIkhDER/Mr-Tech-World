"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { format } from "date-fns";
import {
    AlertCircle,
    ArrowLeft,
    Calendar,
    CheckCircle2,
    Edit,
    ExternalLink,
    FileText,
    MapPin,
    Phone,
    RefreshCw,
    RotateCcw,
    Search,
    ShoppingBag,
    Store,
    TrendingUp,
    Wallet,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import { useSession } from "@/app/lib/auth-client";
import { getDhakaPresetRange } from "@/utils/dhakaDate";
import CollectRetailerDueModal from "@/Components/Modals/CollectRetailerDueModal";
import RetailerLedgerPdfModal from "@/Components/Modals/RetailerLedgerPdfModal";
import RetailerFormModal from "../RetailerFormModal";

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

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDateSafe = (d, pattern = "dd MMM yyyy") => {
    if (!d) return "—";
    try {
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return format(dt, pattern);
    } catch {
        return String(d);
    }
};

export default function RetailerLedgerPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: session } = useSession();

    const [datePreset, setDatePreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [paymentStatus, setPaymentStatus] = useState("all"); // 'all' | 'due' | 'paid'
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [ledgerNewestFirst, setLedgerNewestFirst] = useState(true);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isLedgerPdfOpen, setIsLedgerPdfOpen] = useState(false);
    const [collectDueTarget, setCollectDueTarget] = useState(null); // { mode: 'retailer' } | { mode: 'sale', sale }
    const debounceRef = useRef(null);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            setDebouncedSearch(val);
        }, 300);
    };

    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    const handlePresetClick = (presetId) => {
        setDatePreset(presetId);
        const range = getDhakaPresetRange(presetId);
        if (range) {
            setStartDate(range.startDate);
            setEndDate(range.endDate);
        }
    };

    const clearFilters = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setDatePreset("all");
        setStartDate("");
        setEndDate("");
        setPaymentStatus("all");
        setSearchInput("");
        setDebouncedSearch("");
    };

    const { data, isLoading, isFetching, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ["retailer-details", id, debouncedSearch, startDate, endDate, paymentStatus],
        queryFn: async () => {
            const params = new URLSearchParams();
            if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
            if (startDate) params.set("startDate", startDate);
            if (endDate) params.set("endDate", endDate);
            if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
            const qs = params.toString();
            const url = qs
                ? `/retailer/${encodeURIComponent(id)}/details?${qs}`
                : `/retailer/${encodeURIComponent(id)}/details`;
            const { data: res } = await axiosInstance.get(url);
            return res;
        },
        enabled: Boolean(id),
        placeholderData: keepPreviousData,
    });

    const retailer = data?.retailer || null;
    const lifetimeStats = data?.lifetimeStats || {
        totalOrders: 0,
        dueOrdersCount: 0,
        totalUnits: 0,
        grossSales: 0,
        totalReturnCredit: 0,
        totalCashRefunded: 0,
        totalDueAdjusted: 0,
        netSales: 0,
        netCollected: 0,
        totalDue: 0,
        firstSaleDate: null,
        lastSaleDate: null,
    };
    const filteredStats = data?.filteredStats || lifetimeStats;
    const isFiltered = Boolean(data?.isFiltered);
    const activeStats = isFiltered ? filteredStats : lifetimeStats;

    const unpaidSales = useMemo(
        () => (Array.isArray(data?.unpaidSales) ? data.unpaidSales : []),
        [data]
    );
    const ledgerRows = useMemo(() => {
        const list = Array.isArray(data?.ledger) ? data.ledger : [];
        return ledgerNewestFirst ? [...list].reverse() : list;
    }, [data, ledgerNewestFirst]);

    const invalidateAll = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["retailer-details", id] }),
            queryClient.invalidateQueries({ queryKey: ["retailer-details-for-collect-due"] }),
            queryClient.invalidateQueries({ queryKey: ["retailers"] }),
            queryClient.invalidateQueries({ queryKey: ["retailers-names"] }),
            queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
        ]);
        await refetch();
    };

    if (isLoading) {
        return (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 animate-pulse">
                <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-xl w-56" />
                <div className="h-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl" />
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                        <div
                            key={n}
                            className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"
                        />
                    ))}
                </div>
                <div className="h-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl" />
            </div>
        );
    }

    if (isError || !retailer) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4 my-14">
                <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
                    <AlertCircle size={32} />
                </div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    Retailer Not Found
                </h1>
                <p className="text-sm text-slate-500">
                    Could not find retailer record for ID:{" "}
                    <span className="font-mono font-semibold">{id}</span>.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/retailer")}
                        className="btn btn-sm bg-white border-slate-300 text-slate-700 gap-1.5 cursor-pointer"
                    >
                        <ArrowLeft size={15} /> Back to Retailers
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-blue-600 text-white border-none gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={15} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    const hasLiveDue = lifetimeStats.totalDue > 0;

    return (
        <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-5">
            {/* Top Breadcrumb & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <nav className="flex items-center gap-2 text-xs text-slate-500">
                    <Link
                        href="/retailer"
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600"
                    >
                        <ArrowLeft size={14} /> Retailers
                    </Link>
                    <span>/</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                        {retailer.name}
                    </span>
                </nav>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="btn btn-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} /> Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsLedgerPdfOpen(true)}
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-xl gap-1.5 font-semibold cursor-pointer"
                    >
                        <FileText size={14} /> Ledger
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsEditOpen(true)}
                        className="btn btn-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <Edit size={14} /> Edit Retailer
                    </button>
                    <button
                        type="button"
                        disabled={!hasLiveDue}
                        onClick={() => setCollectDueTarget({ mode: "retailer" })}
                        className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white border-none rounded-xl gap-1.5 font-semibold cursor-pointer"
                    >
                        <Wallet size={15} />
                        <span>
                            {hasLiveDue
                                ? `Collect Due (${fmt(lifetimeStats.totalDue)})`
                                : "No Due Balance"}
                        </span>
                    </button>
                </div>
            </div>

            {/* Retailer Profile Card */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-lg shrink-0 shadow-sm shadow-blue-200">
                            {retailer.name?.slice(0, 2).toUpperCase() || "RT"}
                        </div>
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                                    {retailer.name}
                                </h1>
                                {retailer.retailerCode && (
                                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {retailer.retailerCode}
                                    </span>
                                )}
                                {hasLiveDue ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 tabular-nums">
                                        <AlertCircle size={13} />
                                        Due {fmt(lifetimeStats.totalDue)} ({lifetimeStats.dueOrdersCount}{" "}
                                        {lifetimeStats.dueOrdersCount === 1 ? "invoice" : "invoices"})
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                                        <CheckCircle2 size={12} /> All Settled
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                                {retailer.phone && (
                                    <span className="inline-flex items-center gap-1.5 font-mono">
                                        <Phone size={13} className="text-slate-400" />
                                        {retailer.phone}
                                    </span>
                                )}
                                {retailer.address && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <MapPin size={13} className="text-slate-400" />
                                        {retailer.address}
                                    </span>
                                )}
                                <span className="inline-flex items-center gap-1.5">
                                    <Store size={13} className="text-slate-400" />
                                    Retail Account
                                </span>
                            </div>

                            {retailer.notes && (
                                <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-xl px-3 py-2 max-w-2xl">
                                    Note: {retailer.notes}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="text-xs text-slate-500 lg:text-right space-y-1 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 dark:border-slate-800">
                        <p>
                            Registered:{" "}
                            <strong className="text-slate-700 dark:text-slate-300">
                                {formatDateSafe(retailer.createdAt)}
                            </strong>
                        </p>
                        <p>
                            Last Retail Sale:{" "}
                            <strong className="text-slate-700 dark:text-slate-300">
                                {formatDateSafe(lifetimeStats.lastSaleDate)}
                            </strong>
                        </p>
                    </div>
                </div>
            </section>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <span>{isFiltered ? "Filtered Invoices" : "Retail Invoices"}</span>
                        <ShoppingBag size={14} className="text-blue-500" />
                    </div>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                        {activeStats.totalOrders}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeStats.totalUnits} unit{activeStats.totalUnits === 1 ? "" : "s"} purchased
                    </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <span>{isFiltered ? "Filtered Billed" : "Gross Billed"}</span>
                        <TrendingUp size={14} className="text-indigo-500" />
                    </div>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                        {fmt(activeStats.grossSales)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Net: {fmt(activeStats.netSales)}
                    </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <span>Returns / Adj.</span>
                        <RotateCcw size={14} className="text-amber-500" />
                    </div>
                    <p className="text-xl font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                        {fmt(activeStats.totalReturnCredit)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Due adj: {fmt(activeStats.totalDueAdjusted)}
                    </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <span>{isFiltered ? "Filtered Collected" : "Net Collected"}</span>
                        <Wallet size={14} className="text-emerald-500" />
                    </div>
                    <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                        {fmt(activeStats.netCollected)}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Cash refunded: {fmt(activeStats.totalCashRefunded)}
                    </p>
                </div>

                <div className="col-span-2 lg:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <span>Current Due</span>
                        <AlertCircle
                            size={14}
                            className={hasLiveDue ? "text-rose-500" : "text-emerald-500"}
                        />
                    </div>
                    <p
                        className={`text-xl font-extrabold mt-1 tabular-nums ${
                            hasLiveDue
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                        }`}
                    >
                        {fmt(lifetimeStats.totalDue)}
                    </p>
                    {isFiltered ? (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Filtered due: {fmt(filteredStats.totalDue)}
                        </p>
                    ) : (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {hasLiveDue
                                ? `${lifetimeStats.dueOrdersCount} open invoice(s)`
                                : "No pending due"}
                        </p>
                    )}
                </div>
            </div>

            {/* Search, Filter, Tabs & Ledger Content */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                {/* Search & Filter Controls */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                {/* Date Preset Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                        <Calendar size={13} /> Period:
                    </span>
                    {DATE_PRESETS.map((preset) => (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => handlePresetClick(preset.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                datePreset === preset.id
                                    ? "bg-blue-600 text-white shadow-2xs"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                            }`}
                        >
                            {preset.label}
                        </button>
                    ))}
                </div>

                {/* Search + Custom Date Range + Payment Status + Sort Order */}
                <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
                    <div className="flex-1 min-w-[200px] relative">
                        <input
                            type="text"
                            value={searchInput}
                            onChange={handleSearchChange}
                            placeholder="Search invoice #, product, barcode, IMEI, or note..."
                            className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                        <Search
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        {searchInput && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (debounceRef.current) clearTimeout(debounceRef.current);
                                    setSearchInput("");
                                    setDebouncedSearch("");
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="lg:w-36 shrink-0">
                        <input
                            type="date"
                            aria-label="Start date"
                            value={startDate}
                            onChange={(e) => {
                                setStartDate(e.target.value);
                                setDatePreset("custom");
                            }}
                            className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                        />
                    </div>

                    <div className="lg:w-36 shrink-0">
                        <input
                            type="date"
                            aria-label="End date"
                            value={endDate}
                            onChange={(e) => {
                                setEndDate(e.target.value);
                                setDatePreset("custom");
                            }}
                            className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                        />
                    </div>

                    <div className="lg:w-36 shrink-0">
                        <select
                            aria-label="Payment status filter"
                            value={paymentStatus}
                            onChange={(e) => setPaymentStatus(e.target.value)}
                            className="select select-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                        >
                            <option value="all">All Statuses</option>
                            <option value="due">With Due</option>
                            <option value="paid">Paid / Settled</option>
                        </select>
                    </div>

                    <div className="lg:w-36 shrink-0">
                        <select
                            aria-label="Sort ledger entries"
                            value={ledgerNewestFirst ? "newest" : "oldest"}
                            onChange={(e) => setLedgerNewestFirst(e.target.value === "newest")}
                            className="select select-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                        </select>
                    </div>

                    {isFiltered && (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="btn btn-xs h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border-none font-semibold cursor-pointer shrink-0"
                        >
                            Reset
                        </button>
                    )}
                </div>
                </div>

                {/* ACCOUNT LEDGER TABLE */}
                <div className="overflow-x-auto">
                    <table className="table table-sm w-full">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider">
                                    <th>Date</th>
                                    <th>Type</th>
                                    <th>Reference</th>
                                    <th>Details</th>
                                    <th className="text-right">Billed (Debit)</th>
                                    <th className="text-right">Paid / Adj. (Credit)</th>
                                    <th className="text-right">Running Due</th>
                                </tr>
                            </thead>
                            <tbody
                                className={
                                    isPlaceholderData
                                        ? "opacity-60 transition-opacity duration-150"
                                        : "transition-opacity duration-150"
                                }
                            >
                                {ledgerRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="text-center py-14 text-xs text-slate-400"
                                        >
                                            No ledger entries found for the selected criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    ledgerRows.map((entry) => {
                                        const isSale = entry.entryType === "sale";
                                        const isDueCol = entry.entryType === "due_collection";
                                        const isReturn = entry.entryType === "return";

                                        return (
                                            <tr
                                                key={entry.id}
                                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 text-xs"
                                            >
                                                <td className="whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium">
                                                    <div>{formatDateSafe(entry.date, "dd MMM yyyy")}</div>
                                                    <div className="text-[10px] text-slate-400">
                                                        {formatDateSafe(entry.date, "hh:mm a")}
                                                    </div>
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    {isSale && (
                                                        <span className="badge badge-xs py-2 px-2 bg-blue-50 text-blue-700 border-blue-200 font-bold">
                                                            Sale Invoice
                                                        </span>
                                                    )}
                                                    {isDueCol && (
                                                        <span className="badge badge-xs py-2 px-2 bg-emerald-50 text-emerald-700 border-emerald-200 font-bold">
                                                            Due Collection
                                                        </span>
                                                    )}
                                                    {isReturn && (
                                                        <span className="badge badge-xs py-2 px-2 bg-amber-50 text-amber-800 border-amber-200 font-bold">
                                                            {entry.customerAction === "replace"
                                                                ? "Replacement"
                                                                : "Return"}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap font-mono">
                                                    <Link
                                                        href={`/sales-report/${entry.saleId}`}
                                                        className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                                                    >
                                                        <span>{entry.invoiceNo || entry.reference}</span>
                                                        <ExternalLink size={11} />
                                                    </Link>
                                                    {!isSale && entry.reference && entry.reference !== entry.invoiceNo && (
                                                        <div className="text-[10px] text-slate-400">
                                                            {entry.reference}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="max-w-xs">
                                                    <div className="text-slate-800 dark:text-slate-200 font-medium truncate">
                                                        {entry.description}
                                                    </div>
                                                    {isSale && entry.paidOnSale > 0 && (
                                                        <div className="text-[11px] text-slate-400">
                                                            Paid on sale: {fmt(entry.paidOnSale)} ({entry.method})
                                                        </div>
                                                    )}
                                                    {isDueCol && entry.note && (
                                                        <div className="text-[11px] text-slate-400 truncate">
                                                            {entry.note}
                                                        </div>
                                                    )}
                                                    {isReturn && (
                                                        <div className="text-[11px] text-slate-400">
                                                            {entry.customerAction === "replace"
                                                                ? "Warranty replacement (৳0 balance impact)"
                                                                : `Return credit ${fmt(entry.refundCreditAmount)}${
                                                                      entry.cashRefunded > 0
                                                                          ? ` • Cash refunded ${fmt(entry.cashRefunded)}`
                                                                          : ""
                                                                  }${entry.reason ? ` • ${entry.reason}` : ""}`}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="text-right font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                                                    {entry.debit > 0 ? fmt(entry.debit) : "—"}
                                                </td>
                                                <td className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                                    {entry.credit > 0 ? fmt(entry.credit) : "—"}
                                                </td>
                                                <td className="text-right font-mono font-extrabold tabular-nums whitespace-nowrap">
                                                    <span
                                                        className={
                                                            entry.runningDue > 0
                                                                ? "text-rose-600 dark:text-rose-400"
                                                                : "text-emerald-600 dark:text-emerald-400"
                                                        }
                                                    >
                                                        {fmt(entry.runningDue)}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                </div>
            </section>

            {isEditOpen && (
                <RetailerFormModal
                    key={`edit-${retailer._id}`}
                    retailer={retailer}
                    isOpen={isEditOpen}
                    onClose={() => setIsEditOpen(false)}
                    onSaved={invalidateAll}
                />
            )}

            {collectDueTarget && (
                <CollectRetailerDueModal
                    key={
                        collectDueTarget.mode === "sale"
                            ? `sale-${collectDueTarget.sale._id}`
                            : `retailer-${retailer._id}`
                    }
                    isOpen={Boolean(collectDueTarget)}
                    sale={collectDueTarget.mode === "sale" ? collectDueTarget.sale : null}
                    retailer={
                        collectDueTarget.mode === "retailer"
                            ? { ...retailer, totalDue: lifetimeStats.totalDue }
                            : null
                    }
                    unpaidSales={collectDueTarget.mode === "retailer" ? unpaidSales : null}
                    onClose={() => setCollectDueTarget(null)}
                    onCollected={invalidateAll}
                />
            )}

            <RetailerLedgerPdfModal
                isOpen={isLedgerPdfOpen}
                onClose={() => setIsLedgerPdfOpen(false)}
                retailer={retailer}
                ledger={data?.ledger || []}
                sales={data?.sales || []}
                startDate={startDate}
                endDate={endDate}
                printedBy={session?.user?.name || "Admin"}
            />
        </div>
    );
}
