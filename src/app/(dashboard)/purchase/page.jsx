"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, Search, X, Calendar, FileText, Package, Users, DollarSign, Wallet, TrendingUp, Boxes, Eye, Trash2, ShieldCheck, Smartphone, Barcode, ArrowUpDown, RefreshCw, ChevronLeft, ChevronRight, SlidersHorizontal, RotateCcw, AlertCircle, CheckCircle2, Edit, CreditCard } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import showSwal from "@/utils/showSwal";
import { getDhakaPresetRange } from "@/utils/dhakaDate";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import ActionDropdown from "@/Components/ActionDropdown";
import EditPurchaseModal from "./EditPurchaseModal";
import ReturnToSupplierModal from "./ReturnToSupplierModal";
import PaySupplierDueModal from "@/Components/Modals/PaySupplierDueModal";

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
    const router = useRouter();
    const queryClient = useQueryClient();
    const [editingPurchase, setEditingPurchase] = useState(null);
    const [payDuePurchase, setPayDuePurchase] = useState(null);
    const [returnModalContext, setReturnModalContext] = useState(null);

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

    // Date preset handler (Asia/Dhaka business calendar)
    const handleDatePresetChange = (presetId) => {
        setDatePreset(presetId);
        setCurrentPage(1);
        const range = getDhakaPresetRange(presetId);
        if (range) {
            setStartDate(range.startDate);
            setEndDate(range.endDate);
        }
    };

    // Suppliers for dropdown filter
    const { data: suppliers = [] } = useQuery({
        queryKey: ["suppliers-names-list"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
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
        refetch
    } = useQuery({
        queryKey: ["purchases-report", queryParams],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/purchases?${queryParams}`);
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

    const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
    const paginationRange = useMemo(() => {
        const delta = 2;
        const range = [];
        const rangeWithDots = [];
        let l;

        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
                range.push(i);
            }
        }

        for (const i of range) {
            if (l) {
                if (i - l === 2) {
                    rangeWithDots.push(l + 1);
                } else if (i - l !== 1) {
                    rangeWithDots.push("...");
                }
            }
            rangeWithDots.push(i);
            l = i;
        }

        return rangeWithDots;
    }, [totalPages, currentPage]);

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
        const result = await showSwal({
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
                await axiosInstance.delete(`/purchase/${p._id}`);
                toast.success("Purchase record deleted successfully");
                refetch();
            } catch (err) {
                toast.error(err.response?.data?.message || "Failed to delete purchase record");
            }
        }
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
                        <Wallet className="text-blue-600" size={26} />
                        Purchase Inventory
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Track supplier purchase orders, incoming stock receipts, and serial/IMEI hardware batches.
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        onClick={() => refetch()}
                        title="Refresh purchases"
                        className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 gap-1.5 shadow-2xs"
                    >
                        <RefreshCw size={14} />
                        <span>Refresh</span>
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            setReturnModalContext({
                                supplierId: null,
                                purchaseId: null,
                            })
                        }
                        className="btn btn-sm bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 gap-1.5 shadow-2xs"
                    >
                        <RotateCcw size={14} />
                        <span>Return to Supplier</span>
                    </button>
                    <Link
                        href="/new-purchase"
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none gap-1.5 shadow-sm"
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
                        <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                            <Package size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-teal-600">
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
                            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 transition-colors placeholder:text-slate-400"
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
                                        ? "bg-blue-600 text-white shadow-2xs"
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
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                        >
                            <SlidersHorizontal size={14} />
                            <span>Filters</span>
                            {isFiltered && (
                                <span className="w-2 h-2 rounded-full bg-blue-600"></span>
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
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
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
                                            <span className="loading loading-spinner loading-md text-blue-600" />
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
                                                    className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white rounded-xl mt-1"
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
                                    const isExchangePurchase = p.isExchange === true || p.purchaseType === "exchange";
                                    const dueAmount = Math.max(0, Number(p.dueAmount) || 0);

                                    return (
                                        <tr
                                            key={p._id}
                                            className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                                            onClick={() => router.push(`/purchase/${p._id}`)}
                                        >
                                            {/* Invoice # & Condition */}
                                            <td className="py-4 pl-6 font-medium">
                                                <div className="flex flex-col gap-1 items-start">
                                                    <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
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
                                                                <ShieldCheck size={11} className="text-blue-500" />
                                                                {p.warranty}m
                                                            </span>
                                                        )}
                                                        {p.returnStatus && p.returnStatus !== "none" && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/70 capitalize">
                                                                {p.returnStatus === "full"
                                                                    ? "Full Return"
                                                                    : "Partial Return"}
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
                                                                src={customizeImageWidth(p.productThumbnail, 80)}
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
                                                        <span className="font-semibold text-slate-900 line-clamp-1 group-hover:text-blue-600 transition-colors">
                                                            {p.productName || "Standard Product"}
                                                        </span>
                                                        <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                                                            {p.productBrand && (
                                                                <span className="text-[11px] font-medium text-blue-600">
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
                                                        <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 font-medium">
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
                                                <span className="text-sm font-bold text-slate-900 block">
                                                    {formatCurrency(totalCost)}
                                                </span>
                                                {!isExchangePurchase && dueAmount > 0 && (
                                                    <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80 text-[10px] font-bold font-mono tabular-nums">
                                                        Due {formatCurrency(dueAmount)}
                                                    </span>
                                                )}
                                            </td>

                                            {/* Action Buttons */}
                                            <td
                                                className="text-center pr-6 whitespace-nowrap"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <ActionDropdown>
                                                    <li>
                                                        <Link
                                                            href={`/purchase/${p._id}`}
                                                            className="flex items-center gap-2 text-slate-700 hover:text-blue-600 font-medium"
                                                        >
                                                            <Eye size={14} />
                                                            <span>View Details</span>
                                                        </Link>
                                                    </li>
                                                    <li>
                                                        {p.isExchange === true || p.purchaseType === "exchange" ? (
                                                            <Link
                                                                href={`/all-exchange/${p._id}/edit`}
                                                                className="flex items-center gap-2 text-slate-700 hover:text-amber-600 font-medium"
                                                            >
                                                                <Edit size={14} />
                                                                <span>Edit Exchange</span>
                                                            </Link>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingPurchase(p)}
                                                                className="flex items-center gap-2 text-slate-700 hover:text-amber-600 font-medium"
                                                            >
                                                                <Edit size={14} />
                                                                <span>Edit</span>
                                                            </button>
                                                        )}
                                                    </li>
                                                    {!isExchangePurchase && dueAmount > 0 && (
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setPayDuePurchase(p)}
                                                                className="flex items-center gap-2 text-emerald-700 hover:bg-emerald-50 font-semibold"
                                                            >
                                                                <CreditCard size={14} />
                                                                <span>Pay Due</span>
                                                            </button>
                                                        </li>
                                                    )}
                                                    {!(p.isExchange === true || p.purchaseType === "exchange") &&
                                                        p.returnStatus !== "full" && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setReturnModalContext({
                                                                            supplierId:
                                                                                p.supplierId ||
                                                                                p.supplier?.supplierId ||
                                                                                null,
                                                                            purchaseId: p._id,
                                                                        })
                                                                    }
                                                                    className="flex items-center gap-2 text-slate-700 hover:text-rose-600 font-medium"
                                                                >
                                                                    <RotateCcw size={14} />
                                                                    <span>Return to Supplier</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                    <li className="border-t border-slate-100 mt-1 pt-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeletePurchase(p)}
                                                            className="flex items-center gap-2 text-rose-600 hover:bg-rose-50 font-semibold"
                                                        >
                                                            <Trash2 size={14} />
                                                            <span>Delete Record</span>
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

                {/* ------------------------------------------------------------- */}
                {/* Pagination Controls */}
                {/* ------------------------------------------------------------- */}
                {!isLoading && purchases.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-2 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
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

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={!pagination.hasPrevPage || currentPage <= 1}
                                    className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium cursor-pointer"
                                >
                                    <ChevronLeft size={14} />
                                    <span className="hidden sm:inline">Prev</span>
                                </button>

                                <div className="flex items-center gap-1">
                                    {paginationRange.map((item, idx) => {
                                        if (item === "...") {
                                            return (
                                                <span key={`dots-${idx}`} className="px-1 text-slate-400 text-xs font-bold">
                                                    ...
                                                </span>
                                            );
                                        }
                                        const pageNum = Number(item);
                                        const isActive = (pagination.currentPage || currentPage) === pageNum;
                                        return (
                                            <button
                                                key={pageNum}
                                                type="button"
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`btn btn-xs h-7 w-7 p-0 rounded-lg border font-bold text-xs cursor-pointer ${
                                                    isActive
                                                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                                                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                                                }`}
                                            >
                                                {pageNum}
                                            </button>
                                        );
                                    })}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    disabled={!pagination.hasNextPage || currentPage >= totalPages}
                                    className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium cursor-pointer"
                                >
                                    <span className="hidden sm:inline">Next</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <EditPurchaseModal
                key={editingPurchase?._id || "closed"}
                purchase={editingPurchase}
                isOpen={Boolean(editingPurchase)}
                onClose={() => setEditingPurchase(null)}
                onUpdated={async () => {
                    queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
                    queryClient.invalidateQueries({ queryKey: ["purchase-details"] });
                    queryClient.invalidateQueries({ queryKey: ["products"] });
                    queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
                    queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
                    queryClient.invalidateQueries({ queryKey: ["sales-report"] });
                    await refetch();
                }}
            />

            <ReturnToSupplierModal
                key={
                    returnModalContext
                        ? `ret-${returnModalContext.supplierId || "any"}-${returnModalContext.purchaseId || "all"}`
                        : "ret-closed"
                }
                isOpen={Boolean(returnModalContext)}
                defaultSupplierId={returnModalContext?.supplierId || null}
                defaultPurchaseId={returnModalContext?.purchaseId || null}
                onClose={() => setReturnModalContext(null)}
                onReturned={async () => {
                    queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
                    queryClient.invalidateQueries({ queryKey: ["purchase-details"] });
                    queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] });
                    queryClient.invalidateQueries({ queryKey: ["returns-list"] });
                    queryClient.invalidateQueries({ queryKey: ["pending-send-returns"] });
                    queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] });
                    queryClient.invalidateQueries({ queryKey: ["products"] });
                    queryClient.invalidateQueries({ queryKey: ["product-details"] });
                    queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
                    queryClient.invalidateQueries({ queryKey: ["suppliers"] });
                    queryClient.invalidateQueries({ queryKey: ["supplier-details"] });
                    queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
                    queryClient.invalidateQueries({ queryKey: ["sales-report"] });
                    await refetch();
                }}
            />

            <PaySupplierDueModal
                key={payDuePurchase?._id ? `pay-${payDuePurchase._id}-${payDuePurchase.updatedAt || ""}` : "pay-closed"}
                isOpen={Boolean(payDuePurchase)}
                purchase={payDuePurchase}
                onClose={() => setPayDuePurchase(null)}
                onPaid={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
                        queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                        queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                        queryClient.invalidateQueries({ queryKey: ["supplier-payments"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                    ]);
                    await refetch();
                }}
            />
        </div>
    );
}
