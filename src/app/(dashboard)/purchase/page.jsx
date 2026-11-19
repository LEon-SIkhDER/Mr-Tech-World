"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import axios from "axios";
import Link from "next/link";
import Image from "next/image";
import {
    Plus,
    Search,
    X,
    Calendar,
    FileText,
    Package,
    Users,
    DollarSign,
    Wallet,
    TrendingUp,
    Boxes,
    Eye,
    Trash2,
    Printer,
    ShieldCheck,
    Smartphone,
    Barcode,
    ArrowUpDown,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    SlidersHorizontal,
    RotateCcw,
    AlertCircle,
    CheckCircle2,
    Copy,
    Check
} from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth, subMonths, startOfYear } from "date-fns";
import toast from "react-hot-toast";
import Swal from "sweetalert2";

const DATE_PRESETS = [
    { id: "all", label: "All Time" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "last7days", label: "Last 7 Days" },
    { id: "last30days", label: "Last 30 Days" },
    { id: "thisMonth", label: "This Month" },
    { id: "lastMonth", label: "Last Month" },
    { id: "thisYear", label: "This Year" }
];

const SORT_OPTIONS = [
    { value: "createdAt-desc", label: "Date: Newest First" },
    { value: "createdAt-asc", label: "Date: Oldest First" },
    { value: "totalCost-desc", label: "Total Cost: High to Low" },
    { value: "totalCost-asc", label: "Total Cost: Low to High" },
    { value: "totalQuantity-desc", label: "Quantity: High to Low" },
    { value: "totalQuantity-asc", label: "Quantity: Low to High" },
    { value: "productName-asc", label: "Product: A to Z" },
    { value: "supplierName-asc", label: "Supplier: A to Z" }
];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export default function PurchasesPage() {
    // -------------------------------------------------------------
    // Filter State
    // -------------------------------------------------------------
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const debounceTimer = useRef(null);

    const [datePreset, setDatePreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [selectedSupplier, setSelectedSupplier] = useState("all");
    const [selectedCondition, setSelectedCondition] = useState("all");
    const [selectedHasImei, setSelectedHasImei] = useState("all");
    const [minAmount, setMinAmount] = useState("");
    const [maxAmount, setMaxAmount] = useState("");

    const [sortSetting, setSortSetting] = useState("createdAt-desc");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    // Selected purchase for details modal
    const [viewingPurchase, setViewingPurchase] = useState(null);
    const [copiedImei, setCopiedImei] = useState("");

    // Debounce search input for instant, non-blocking querying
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

    // Date preset handler
    const handleDatePresetChange = (presetId) => {
        setDatePreset(presetId);
        setCurrentPage(1);
        const now = new Date();

        switch (presetId) {
            case "all":
                setStartDate("");
                setEndDate("");
                break;
            case "today": {
                const todayStr = format(now, "yyyy-MM-dd");
                setStartDate(todayStr);
                setEndDate(todayStr);
                break;
            }
            case "yesterday": {
                const yestStr = format(subDays(now, 1), "yyyy-MM-dd");
                setStartDate(yestStr);
                setEndDate(yestStr);
                break;
            }
            case "last7days":
                setStartDate(format(subDays(now, 6), "yyyy-MM-dd"));
                setEndDate(format(now, "yyyy-MM-dd"));
                break;
            case "last30days":
                setStartDate(format(subDays(now, 29), "yyyy-MM-dd"));
                setEndDate(format(now, "yyyy-MM-dd"));
                break;
            case "thisMonth":
                setStartDate(format(startOfMonth(now), "yyyy-MM-dd"));
                setEndDate(format(endOfMonth(now), "yyyy-MM-dd"));
                break;
            case "lastMonth": {
                const prev = subMonths(now, 1);
                setStartDate(format(startOfMonth(prev), "yyyy-MM-dd"));
                setEndDate(format(endOfMonth(prev), "yyyy-MM-dd"));
                break;
            }
            case "thisYear":
                setStartDate(format(startOfYear(now), "yyyy-MM-dd"));
                setEndDate(format(now, "yyyy-MM-dd"));
                break;
            default:
                break;
        }
    };

    // Suppliers for dropdown filter
    const { data: suppliers = [] } = useQuery({
        queryKey: ["suppliers-names-list"],
        queryFn: async () => {
            const { data } = await axios.get("http://localhost:5000/suppliers/names");
            return Array.isArray(data) ? data : [];
        }
    });

    // Parse sort setting
    const [sortBy, sortOrder] = useMemo(() => {
        const parts = sortSetting.split("-");
        return [parts[0] || "createdAt", parts[1] || "desc"];
    }, [sortSetting]);

    // Query purchases with aggregation
    const queryParams = useMemo(() => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        if (selectedSupplier !== "all") params.set("supplierId", selectedSupplier);
        if (selectedCondition !== "all") params.set("condition", selectedCondition);
        if (selectedHasImei !== "all") params.set("hasImei", selectedHasImei);
        if (minAmount) params.set("minAmount", minAmount);
        if (maxAmount) params.set("maxAmount", maxAmount);
        params.set("sortBy", sortBy);
        params.set("sortOrder", sortOrder);
        params.set("page", currentPage);
        params.set("limit", limit);
        return params.toString();
    }, [
        debouncedSearch,
        startDate,
        endDate,
        selectedSupplier,
        selectedCondition,
        selectedHasImei,
        minAmount,
        maxAmount,
        sortBy,
        sortOrder,
        currentPage,
        limit
    ]);

    const {
        data: purchasesData,
        isLoading,
        isFetching,
        refetch
    } = useQuery({
        queryKey: ["purchases-report", queryParams],
        queryFn: async () => {
            const { data } = await axios.get(`http://localhost:5000/purchases?${queryParams}`);
            return data;
        },
        placeholderData: keepPreviousData
    });

    const purchases = purchasesData?.purchases || [];
    const filteredStats = purchasesData?.filteredStats || {
        totalPurchases: 0,
        totalInvestment: 0,
        totalQuantity: 0,
        totalSubtotal: 0,
        totalShipping: 0,
        totalExtra: 0,
        avgPurchaseCost: 0,
        uniqueSuppliersCount: 0,
        uniqueProductsCount: 0
    };
    const overallStats = purchasesData?.overallStats || filteredStats;
    const pagination = purchasesData?.pagination || {
        totalCount: purchases.length,
        totalPages: 1,
        currentPage: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false
    };

    const isFiltered = Boolean(
        debouncedSearch ||
        startDate ||
        endDate ||
        selectedSupplier !== "all" ||
        selectedCondition !== "all" ||
        selectedHasImei !== "all" ||
        minAmount ||
        maxAmount
    );

    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setDatePreset("all");
        setStartDate("");
        setEndDate("");
        setSelectedSupplier("all");
        setSelectedCondition("all");
        setSelectedHasImei("all");
        setMinAmount("");
        setMaxAmount("");
        setSortSetting("createdAt-desc");
        setCurrentPage(1);
    };

    const handleDeletePurchase = async (p) => {
        const inv = p.invoiceNo ? `Invoice #${p.invoiceNo}` : p.productName || "this purchase";
        const result = await Swal.fire({
            title: "Delete Purchase Record?",
            text: `Are you sure you want to delete ${inv}? This will remove the transaction record.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#ef4444",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Yes, delete it",
            scrollbarPadding: false,
            heightAuto: false,
        });

        if (result.isConfirmed) {
            try {
                await axios.delete(`http://localhost:5000/purchase/${p._id}`);
                toast.success("Purchase record deleted successfully");
                refetch();
                if (viewingPurchase?._id === p._id) {
                    setViewingPurchase(null);
                }
            } catch (err) {
                toast.error(err.response?.data?.message || "Failed to delete purchase record");
            }
        }
    };

    const handleCopy = (text) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedImei(text);
        toast.success(`Copied: ${text}`);
        setTimeout(() => setCopiedImei(""), 2000);
    };

    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return `৳${num.toLocaleString("en-BD", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return "—";
        try {
            return format(new Date(dateStr), "dd MMM yyyy");
        } catch {
            return String(dateStr);
        }
    };

    return (
        <div className="p-4 md:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto min-h-screen">
            {/* ------------------------------------------------------------- */}
            {/* Header */}
            {/* ------------------------------------------------------------- */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                        <Wallet className="text-indigo-600" size={26} />
                        Purchase Inventory
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Track supplier purchase orders, incoming stock receipts, and serial/IMEI hardware batches.
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        onClick={() => refetch()}
                        disabled={isFetching}
                        title="Refresh purchases"
                        className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 gap-1.5 shadow-2xs"
                    >
                        <RefreshCw size={14} className={isFetching ? "animate-spin text-indigo-600" : ""} />
                        <span>Refresh</span>
                    </button>
                    <Link
                        href="/new-purchase"
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none gap-1.5 shadow-sm"
                    >
                        <Plus size={16} />
                        <span>New Purchase</span>
                    </Link>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* KPI Summary Cards */}
            {/* ------------------------------------------------------------- */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* Total Purchases */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Total Invoices
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                            <FileText size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                            {filteredStats.totalPurchases}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            {isFiltered ? `of ${overallStats.totalPurchases} total` : "lifetime transactions"}
                        </p>
                    </div>
                </div>

                {/* Total Investment / Cost */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Total Investment
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <DollarSign size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-emerald-600">
                            {formatCurrency(filteredStats.totalInvestment)}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Goods: {formatCurrency(filteredStats.totalSubtotal)}
                        </p>
                    </div>
                </div>

                {/* Stock Inflow (Units) */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Units Received
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                            <Package size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-purple-600">
                            {filteredStats.totalQuantity} <span className="text-xs font-medium text-slate-500">pcs</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            across {filteredStats.uniqueProductsCount} product(s)
                        </p>
                    </div>
                </div>

                {/* Avg Purchase Value */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Avg Bill Value
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                            <TrendingUp size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                            {formatCurrency(filteredStats.avgPurchaseCost)}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            from {filteredStats.uniqueSuppliersCount} supplier(s)
                        </p>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Filter & Search Bar */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3.5">
                {/* Primary Row: Search, Date Presets, Quick Dropdowns */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1 min-w-[240px]">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={handleSearchChange}
                            placeholder="Search by Invoice #, Product, Supplier, Barcode, or IMEI..."
                            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 transition-colors placeholder:text-slate-400"
                        />
                        {searchInput && (
                            <button
                                onClick={clearSearch}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Date Presets Pills */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                        {DATE_PRESETS.map((preset) => (
                            <button
                                key={preset.id}
                                onClick={() => handleDatePresetChange(preset.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${datePreset === preset.id
                                        ? "bg-indigo-600 text-white shadow-2xs"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    }`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {/* Advanced Filter Toggle & Reset */}
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            onClick={() => setShowAdvancedFilters((prev) => !prev)}
                            className={`btn btn-sm gap-1.5 rounded-xl border ${showAdvancedFilters || isFiltered
                                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                        >
                            <SlidersHorizontal size={14} />
                            <span>Filters</span>
                            {isFiltered && (
                                <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                            )}
                        </button>

                        {isFiltered && (
                            <button
                                onClick={handleResetFilters}
                                title="Reset all filters"
                                className="btn btn-sm btn-ghost text-slate-500 hover:text-rose-600 gap-1 rounded-xl"
                            >
                                <RotateCcw size={14} />
                                <span className="hidden sm:inline">Reset</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Collapsible Advanced Filters */}
                {showAdvancedFilters && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {/* Supplier Filter */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Supplier
                            </label>
                            <select
                                value={selectedSupplier}
                                onChange={(e) => {
                                    setSelectedSupplier(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                <option value="all">All Suppliers</option>
                                {suppliers.map((sup) => (
                                    <option key={sup._id} value={sup._id}>
                                        {sup.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Condition Filter */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Condition
                            </label>
                            <select
                                value={selectedCondition}
                                onChange={(e) => {
                                    setSelectedCondition(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                <option value="all">All Conditions</option>
                                <option value="new">New</option>
                                <option value="refurbished">Refurbished</option>
                                <option value="used">Used</option>
                            </select>
                        </div>

                        {/* IMEI Tracking Filter */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Hardware Serial
                            </label>
                            <select
                                value={selectedHasImei}
                                onChange={(e) => {
                                    setSelectedHasImei(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                <option value="all">All Types</option>
                                <option value="true">IMEI Tracked</option>
                                <option value="false">Standard Barcode</option>
                            </select>
                        </div>

                        {/* Sort Order */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Sort By
                            </label>
                            <select
                                value={sortSetting}
                                onChange={(e) => {
                                    setSortSetting(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {SORT_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Custom Start Date */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Start Date
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setDatePreset("custom");
                                    setCurrentPage(1);
                                }}
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        {/* Custom End Date */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                End Date
                            </label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setDatePreset("custom");
                                    setCurrentPage(1);
                                }}
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Purchase Records Table */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="table w-full">
                        {/* Table Header */}
                        <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                                <th className="py-3.5 pl-6">Invoice #</th>
                                <th>Date</th>
                                <th>Target Product</th>
                                <th>Supplier / Vendor</th>
                                <th className="text-center">Variants</th>
                                <th className="text-center">Qty</th>
                                <th className="text-right">Subtotal</th>
                                <th className="text-right">Total Cost</th>
                                <th className="text-center pr-6">Action</th>
                            </tr>
                        </thead>

                        {/* Table Body */}
                        <tbody className="divide-y divide-slate-100 text-sm">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={9} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <span className="loading loading-spinner loading-md text-indigo-600" />
                                            <p className="text-xs font-medium text-slate-500">
                                                Loading purchase records at light speed...
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : purchases.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <AlertCircle size={24} />
                                            </div>
                                            <h3 className="text-base font-semibold text-slate-800">
                                                No purchase records found
                                            </h3>
                                            <p className="text-xs text-slate-500 text-center">
                                                {isFiltered
                                                    ? "No purchases match your active filters or search criteria. Try resetting filters."
                                                    : "You haven't recorded any purchases yet. Click 'New Purchase' to stock inventory."}
                                            </p>
                                            {isFiltered ? (
                                                <button
                                                    onClick={handleResetFilters}
                                                    className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-lg mt-1"
                                                >
                                                    Clear All Filters
                                                </button>
                                            ) : (
                                                <Link
                                                    href="/new-purchase"
                                                    className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl mt-1"
                                                >
                                                    Record First Purchase
                                                </Link>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                purchases.map((p) => {
                                    const invoiceDisplay = p.invoiceNo?.trim() || `PO-${p._id.toString().slice(-6).toUpperCase()}`;
                                    const hasImei = p.hasImei === true;
                                    const variantsCount = p.totalVariants ?? p.variants?.length ?? 1;
                                    const totalQty = p.totalQuantity ?? p.variants?.reduce((sum, v) => sum + (Number(v.quantity) || 0), 0) ?? 0;
                                    const totalCost = p.totalCost ?? 0;
                                    const subtotal = p.subtotal ?? totalCost;
                                    const extraFees = (Number(p.shippingCost) || 0) + (Number(p.extraCost) || 0);

                                    return (
                                        <tr
                                            key={p._id}
                                            className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                                            onClick={() => setViewingPurchase(p)}
                                        >
                                            {/* Invoice # & Condition */}
                                            <td className="py-4 pl-6 font-medium">
                                                <div className="flex flex-col gap-1 items-start">
                                                    <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                                                        {invoiceDisplay}
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${p.condition === "new"
                                                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                                                                    : p.condition === "refurbished"
                                                                        ? "bg-amber-50 text-amber-700 border border-amber-200/60"
                                                                        : "bg-slate-100 text-slate-600 border border-slate-200"
                                                                }`}
                                                        >
                                                            {p.condition || "new"}
                                                        </span>
                                                        {p.warranty > 0 && (
                                                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 font-medium">
                                                                <ShieldCheck size={11} className="text-indigo-500" />
                                                                {p.warranty}m
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Date */}
                                            <td className="whitespace-nowrap">
                                                <div className="text-xs text-slate-700 font-medium">
                                                    {formatDate(p.purchaseDate || p.createdAt)}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {p.createdAt ? format(new Date(p.createdAt), "hh:mm a") : ""}
                                                </div>
                                            </td>

                                            {/* Target Product */}
                                            <td>
                                                <div className="flex items-center gap-3">
                                                    {p.productThumbnail ? (
                                                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0 relative">
                                                            <img
                                                                src={p.productThumbnail}
                                                                alt={p.productName || "Product"}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                                            <Package size={18} />
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <span className="font-semibold text-slate-900 line-clamp-1 group-hover:text-indigo-600 transition-colors">
                                                            {p.productName || "Standard Product"}
                                                        </span>
                                                        <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                                                            {p.productBrand && (
                                                                <span className="text-[11px] font-medium text-indigo-600">
                                                                    {p.productBrand}
                                                                </span>
                                                            )}
                                                            <span className="text-[10px] bg-slate-100 px-1.5 py-0.2 rounded text-slate-600 uppercase">
                                                                {p.productType || "simple"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Supplier / Vendor */}
                                            <td className="whitespace-nowrap">
                                                <div className="flex items-center gap-1.5 font-medium text-slate-800 text-xs">
                                                    <Users size={13} className="text-slate-400 shrink-0" />
                                                    <span>{p.supplierName || p.supplier || "Vendor"}</span>
                                                </div>
                                            </td>

                                            {/* Variants */}
                                            <td className="text-center whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                                                    <Boxes size={12} className="text-slate-500" />
                                                    {variantsCount} {variantsCount === 1 ? "var" : "vars"}
                                                </span>
                                            </td>

                                            {/* Qty & IMEI */}
                                            <td className="text-center whitespace-nowrap">
                                                <div className="flex flex-col items-center gap-0.5">
                                                    <span className="font-semibold text-xs text-slate-900 bg-slate-100/90 px-2.5 py-0.5 rounded-md">
                                                        {totalQty} pcs
                                                    </span>
                                                    {hasImei && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] text-indigo-600 font-medium">
                                                            <Smartphone size={10} />
                                                            {p.totalImeis || totalQty} IMEIs
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Subtotal */}
                                            <td className="text-right whitespace-nowrap font-medium text-xs text-slate-600">
                                                {formatCurrency(subtotal)}
                                                {extraFees > 0 && (
                                                    <div className="text-[10px] text-slate-400">
                                                        +{formatCurrency(extraFees)} fees
                                                    </div>
                                                )}
                                            </td>

                                            {/* Total Cost */}
                                            <td className="text-right whitespace-nowrap">
                                                <span className="text-sm font-bold text-slate-900">
                                                    {formatCurrency(totalCost)}
                                                </span>
                                            </td>

                                            {/* Action Buttons */}
                                            <td
                                                className="text-center pr-6 whitespace-nowrap"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div className="flex items-center justify-center gap-1">
                                                    <button
                                                        onClick={() => setViewingPurchase(p)}
                                                        title="View Invoice & Batches"
                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        <Eye size={16} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeletePurchase(p)}
                                                        title="Delete Purchase Record"
                                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* ------------------------------------------------------------- */}
                {/* Pagination Controls */}
                {/* ------------------------------------------------------------- */}
                {!isLoading && purchases.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
                        {/* Summary info */}
                        <div>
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
                            purchases
                        </div>

                        {/* Page Size & Navigation */}
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5">
                                <span className="text-slate-500">Rows:</span>
                                <select
                                    value={limit}
                                    onChange={(e) => {
                                        setLimit(Number(e.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="select select-xs bg-white border-slate-200 rounded-md font-medium text-slate-700"
                                >
                                    {PAGE_SIZE_OPTIONS.map((sz) => (
                                        <option key={sz} value={sz}>
                                            {sz}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={!pagination.hasPrevPage}
                                    className="btn btn-xs bg-white border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg disabled:opacity-40"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Prev</span>
                                </button>
                                <span className="px-2 font-medium text-slate-700">
                                    {pagination.currentPage} / {pagination.totalPages}
                                </span>
                                <button
                                    onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
                                    disabled={!pagination.hasNextPage}
                                    className="btn btn-xs bg-white border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg disabled:opacity-40"
                                >
                                    <span>Next</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Purchase Details Modal (Full Invoice, Batches, & IMEIs) */}
            {/* ------------------------------------------------------------- */}
            {viewingPurchase && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in"
                    onClick={() => setViewingPurchase(null)}
                >
                    <div
                        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full my-8 overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between p-6 border-b border-slate-200 bg-slate-50/70">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">
                                        {viewingPurchase.invoiceNo || "NO-INVOICE-#"}
                                    </span>
                                    <span
                                        className={`text-xs font-semibold px-2 py-0.5 rounded uppercase ${viewingPurchase.condition === "new"
                                                ? "bg-emerald-100 text-emerald-700"
                                                : "bg-slate-200 text-slate-700"
                                            }`}
                                    >
                                        {viewingPurchase.condition || "new"}
                                    </span>
                                </div>
                                <h2 className="text-xl font-bold text-slate-900 mt-1">
                                    {viewingPurchase.productName || "Catalog Product"}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Received on {formatDate(viewingPurchase.purchaseDate || viewingPurchase.createdAt)} •
                                    Vendor:{" "}
                                    <span className="font-semibold text-slate-700">
                                        {viewingPurchase.supplierName || viewingPurchase.supplier || "N/A"}
                                    </span>
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => window.print()}
                                    title="Print purchase invoice"
                                    className="btn btn-sm bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl gap-1.5 shadow-2xs"
                                >
                                    <Printer size={15} />
                                    <span className="hidden sm:inline">Print</span>
                                </button>
                                <button
                                    onClick={() => setViewingPurchase(null)}
                                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>

                        {/* Modal Content */}
                        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                            {/* Summary Stat Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                        Total Quantity
                                    </span>
                                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                                        {viewingPurchase.totalQuantity ??
                                            viewingPurchase.variants?.reduce(
                                                (acc, v) => acc + (Number(v.quantity) || 0),
                                                0
                                            ) ??
                                            0}{" "}
                                        pcs
                                    </p>
                                </div>

                                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                        Subtotal (Goods)
                                    </span>
                                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                                        {formatCurrency(viewingPurchase.subtotal || viewingPurchase.totalCost)}
                                    </p>
                                </div>

                                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                        Extra Costs
                                    </span>
                                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                                        {formatCurrency(
                                            (Number(viewingPurchase.shippingCost) || 0) +
                                            (Number(viewingPurchase.extraCost) || 0)
                                        )}
                                    </p>
                                </div>

                                <div className="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200">
                                    <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
                                        Grand Total
                                    </span>
                                    <p className="text-lg font-bold text-emerald-700 mt-0.5">
                                        {formatCurrency(viewingPurchase.totalCost)}
                                    </p>
                                </div>
                            </div>

                            {/* Variants & Batch Pricing Table */}
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 mb-2.5 flex items-center gap-1.5">
                                    <Boxes size={16} className="text-indigo-600" />
                                    Purchased Variant Configurations &amp; IMEIs
                                </h3>

                                <div className="border border-slate-200 rounded-xl overflow-hidden">
                                    <table className="table w-full text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                                <th>Variant</th>
                                                <th>Barcode</th>
                                                <th className="text-right">Unit Purchase</th>
                                                <th className="text-right">Retail</th>
                                                <th className="text-right">MRP</th>
                                                <th className="text-center">Qty</th>
                                                <th className="text-right">Total Cost</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {viewingPurchase.variants?.map((v, i) => {
                                                const vQty = Number(v.quantity) || 0;
                                                const vCost = Number(v.purchasePrice) || 0;
                                                const vTotal = vQty * vCost;
                                                const imeis = Array.isArray(v.imeis) ? v.imeis : [];

                                                return (
                                                    <React.Fragment key={v.variantId || i}>
                                                        <tr className="hover:bg-slate-50/50">
                                                            <td className="font-semibold text-slate-900">
                                                                {v.title || "Standard"}
                                                            </td>
                                                            <td className="font-mono text-slate-500">
                                                                {v.barcode || "—"}
                                                            </td>
                                                            <td className="text-right font-medium text-slate-700">
                                                                {formatCurrency(vCost)}
                                                            </td>
                                                            <td className="text-right text-slate-600">
                                                                {formatCurrency(v.retailPrice)}
                                                            </td>
                                                            <td className="text-right text-slate-400">
                                                                {formatCurrency(v.mrp)}
                                                            </td>
                                                            <td className="text-center font-bold text-slate-900">
                                                                {vQty}
                                                            </td>
                                                            <td className="text-right font-bold text-slate-900">
                                                                {formatCurrency(vTotal)}
                                                            </td>
                                                        </tr>

                                                        {/* Nested IMEIs display */}
                                                        {imeis.length > 0 && (
                                                            <tr className="bg-indigo-50/30">
                                                                <td colSpan={7} className="py-2.5 px-4">
                                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                                        <span className="text-[11px] font-semibold text-indigo-700 flex items-center gap-1 mr-1">
                                                                            <Smartphone size={12} />
                                                                            Registered IMEIs ({imeis.length}):
                                                                        </span>
                                                                        {imeis.map((item, imeiIdx) => {
                                                                            const im1 = item.imei1 || item.imei || item;
                                                                            const im2 = item.imei2 || "";
                                                                            const isCopied = copiedImei === im1;

                                                                            return (
                                                                                <button
                                                                                    key={imeiIdx}
                                                                                    onClick={() => handleCopy(im1)}
                                                                                    title="Click to copy IMEI"
                                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-indigo-200 text-[11px] font-mono text-slate-700 hover:border-indigo-400 transition-colors cursor-pointer"
                                                                                >
                                                                                    <span>{im1}</span>
                                                                                    {im2 && <span className="text-slate-400">/{im2}</span>}
                                                                                    {isCopied ? (
                                                                                        <Check size={11} className="text-emerald-600" />
                                                                                    ) : (
                                                                                        <Copy size={11} className="text-slate-400" />
                                                                                    )}
                                                                                </button>
                                                                            );
                                                                        })}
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
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="flex items-center justify-between p-4 px-6 border-t border-slate-200 bg-slate-50/70">
                            <button
                                onClick={() => handleDeletePurchase(viewingPurchase)}
                                className="btn btn-sm btn-ghost text-rose-600 hover:bg-rose-50 gap-1.5 rounded-xl cursor-pointer"
                            >
                                <Trash2 size={15} />
                                <span>Delete Record</span>
                            </button>

                            <button
                                onClick={() => setViewingPurchase(null)}
                                className="btn btn-sm bg-slate-800 hover:bg-slate-900 text-white rounded-xl px-5"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
