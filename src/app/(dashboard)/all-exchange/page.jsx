"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowRightLeft,
    Plus,
    Search,
    X,
    RefreshCw,
    SlidersHorizontal,
    RotateCcw,
    Eye,
    Edit,
    Trash2,
    Smartphone,
    User,
    Phone,
    Wrench,
    CheckCircle2,
    AlertCircle,
    DollarSign,
    Wallet,
    TrendingUp,
    ChevronLeft,
    ChevronRight,
    Power,
    Package,
    FileText,
    ShieldAlert,
    BatteryCharging
} from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth, subMonths, startOfYear } from "date-fns";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import ActionDropdown from "@/Components/ActionDropdown";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import EditExchangeModal from "./EditExchangeModal";
import CompleteRepairModal from "./CompleteRepairModal";
import SettleDueModal from "./SettleDueModal";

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

const OPTION_TYPES = [
    { value: "all", label: "All Types" },
    { value: "1", label: "Exchange (1:1 Swap)" },
    { value: "2", label: "Pay-In (Customer Paid)" },
    { value: "3", label: "Pay-Out (Shop Paid)" },
    { value: "4", label: "Purchase (Buyback)" }
];

const PAYMENT_STATUSES = [
    { value: "all", label: "All Settlements" },
    { value: "paid", label: "Paid / Settled" },
    { value: "partial", label: "Partial" },
    { value: "due", label: "Due" },
    { value: "unsettled", label: "Any Unsettled" }
];

const PAYMENT_METHODS = [
    { value: "all", label: "All Methods" },
    { value: "Cash", label: "Cash" },
    { value: "bKash", label: "bKash" },
    { value: "Nagad", label: "Nagad" },
    { value: "Card", label: "Card" },
    { value: "Bank Transfer", label: "Bank Transfer" },
    { value: "Others", label: "Others" },
    { value: "Trade-In Credit", label: "Trade-In Credit" }
];

const PHYSICAL_GRADES = [
    { value: "all", label: "All Grades" },
    { value: "good", label: "Good" },
    { value: "average", label: "Average" },
    { value: "damaged", label: "Damaged" },
    { value: "faulty", label: "Faulty" }
];

const DEVICE_STATUSES = [
    { value: "all", label: "All Device Status" },
    { value: "active", label: "Active (In Stock)" },
    { value: "pending_repair", label: "Pending Repair" },
    { value: "sold", label: "Resold" },
    { value: "inactive", label: "Inactive" },
    { value: "removed", label: "Removed" }
];

const SORT_OPTIONS = [
    { value: "createdAt-desc", label: "Date: Newest First" },
    { value: "createdAt-asc", label: "Date: Oldest First" },
    { value: "tradeInValue-desc", label: "Trade-In Value: High to Low" },
    { value: "tradeInValue-asc", label: "Trade-In Value: Low to High" },
    { value: "totalInvestment-desc", label: "Investment: High to Low" },
    { value: "storeFinalPrice-desc", label: "Store Price: High to Low" },
    { value: "totalDue-desc", label: "Due Amount: High to Low" },
    { value: "customerName-asc", label: "Customer: A to Z" },
    { value: "productName-asc", label: "Device: A to Z" }
];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const getOptionBadgeClass = (optionId) => {
    switch (optionId) {
        case 1:
            return "bg-indigo-50 text-indigo-700 border-indigo-200";
        case 2:
            return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case 3:
            return "bg-violet-50 text-violet-700 border-violet-200";
        case 4:
            return "bg-amber-50 text-amber-800 border-amber-200";
        default:
            return "bg-slate-100 text-slate-700 border-slate-200";
    }
};

const getGradeBadgeClass = (grade) => {
    switch (String(grade || "").toLowerCase()) {
        case "good":
            return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case "average":
            return "bg-amber-50 text-amber-700 border-amber-200";
        case "damaged":
            return "bg-orange-50 text-orange-700 border-orange-200";
        case "faulty":
            return "bg-rose-50 text-rose-700 border-rose-200";
        default:
            return "bg-slate-100 text-slate-600 border-slate-200";
    }
};

const getDeviceStatusMeta = (status) => {
    switch (String(status || "").toLowerCase()) {
        case "active":
            return { label: "In Stock", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
        case "pending_repair":
            return { label: "Pending Repair", cls: "bg-amber-50 text-amber-700 border-amber-200" };
        case "sold":
            return { label: "Resold", cls: "bg-sky-50 text-sky-700 border-sky-200" };
        case "inactive":
        case "deactive":
            return { label: "Inactive", cls: "bg-slate-100 text-slate-600 border-slate-200" };
        case "removed":
            return { label: "Removed", cls: "bg-rose-50 text-rose-600 border-rose-200" };
        default:
            return { label: status || "Unknown", cls: "bg-slate-100 text-slate-600 border-slate-200" };
    }
};

const getImeiText = (imeiObj) => {
    if (!imeiObj) return "";
    if (typeof imeiObj === "object") return imeiObj.imei1 || "";
    return String(imeiObj);
};

export default function AllExchangePage() {
    const router = useRouter();
    const queryClient = useQueryClient();

    // -------------------------------------------------------------
    // Search & Filter State
    // -------------------------------------------------------------
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const debounceTimer = useRef(null);

    const [datePreset, setDatePreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [optionType, setOptionType] = useState("all");
    const [paymentStatus, setPaymentStatus] = useState("all");
    const [paymentMethod, setPaymentMethod] = useState("all");
    const [physicalGrade, setPhysicalGrade] = useState("all");
    const [deviceStatus, setDeviceStatus] = useState("all");
    const [hasImei, setHasImei] = useState("all");
    const [hasDeviceIssues, setHasDeviceIssues] = useState("all");
    const [minAmount, setMinAmount] = useState("");
    const [maxAmount, setMaxAmount] = useState("");

    const [sortSetting, setSortSetting] = useState("createdAt-desc");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    // Edit, Settle Due & Repair Completion Modal State
    const [editingExchange, setEditingExchange] = useState(null);
    const [settlingExchange, setSettlingExchange] = useState(null);
    const [activatingExchange, setActivatingExchange] = useState(null);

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

    const [sortBy, sortOrder] = useMemo(() => {
        const parts = sortSetting.split("-");
        return [parts[0] || "createdAt", parts[1] || "desc"];
    }, [sortSetting]);

    const queryParams = useMemo(() => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        if (optionType !== "all") params.set("optionId", optionType);
        if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
        if (paymentMethod !== "all") params.set("paymentMethod", paymentMethod);
        if (physicalGrade !== "all") params.set("physicalGrade", physicalGrade);
        if (deviceStatus !== "all") params.set("deviceStatus", deviceStatus);
        if (hasImei !== "all") params.set("hasImei", hasImei);
        if (hasDeviceIssues !== "all") params.set("hasDeviceIssues", hasDeviceIssues);
        if (minAmount) params.set("minAmount", minAmount);
        if (maxAmount) params.set("maxAmount", maxAmount);
        params.set("sortBy", sortBy);
        params.set("sortOrder", sortOrder);
        params.set("page", String(currentPage));
        params.set("limit", String(limit));
        return params.toString();
    }, [
        debouncedSearch,
        startDate,
        endDate,
        optionType,
        paymentStatus,
        paymentMethod,
        physicalGrade,
        deviceStatus,
        hasImei,
        hasDeviceIssues,
        minAmount,
        maxAmount,
        sortBy,
        sortOrder,
        currentPage,
        limit
    ]);

    const {
        data: exchangesData,
        isLoading,
        isFetching,
        isError,
        error,
        refetch
    } = useQuery({
        queryKey: ["exchanges-list", queryParams],
        queryFn: async () => {
            const { data } = await axios.get(`http://localhost:5000/exchanges?${queryParams}`);
            return data;
        },
        placeholderData: keepPreviousData
    });

    const exchanges = exchangesData?.exchanges || [];
    const filteredStats = exchangesData?.filteredStats || {
        totalExchanges: 0,
        totalTradeInValue: 0,
        totalStoreDeviceValue: 0,
        totalRepairCost: 0,
        totalInvestment: 0,
        totalTargetResaleValue: 0,
        totalCashIn: 0,
        totalCashOut: 0,
        netCashFlow: 0,
        totalCustomerDue: 0,
        totalShopDue: 0,
        totalDue: 0,
        avgTradeInValue: 0,
        pendingRepairCount: 0,
        activeStockCount: 0,
        resoldCount: 0,
        optionCounts: { exchange: 0, payIn: 0, payOut: 0, purchase: 0 }
    };
    const overallStats = exchangesData?.overallStats || filteredStats;
    const pagination = exchangesData?.pagination || {
        totalCount: exchanges.length,
        totalPages: 1,
        currentPage: 1,
        limit,
        hasNextPage: false,
        hasPrevPage: false
    };

    const isFiltered = Boolean(
        debouncedSearch.trim() ||
        startDate ||
        endDate ||
        optionType !== "all" ||
        paymentStatus !== "all" ||
        paymentMethod !== "all" ||
        physicalGrade !== "all" ||
        deviceStatus !== "all" ||
        hasImei !== "all" ||
        hasDeviceIssues !== "all" ||
        minAmount ||
        maxAmount
    );

    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setDatePreset("all");
        setStartDate("");
        setEndDate("");
        setOptionType("all");
        setPaymentStatus("all");
        setPaymentMethod("all");
        setPhysicalGrade("all");
        setDeviceStatus("all");
        setHasImei("all");
        setHasDeviceIssues("all");
        setMinAmount("");
        setMaxAmount("");
        setSortSetting("createdAt-desc");
        setCurrentPage(1);
    };

    const invalidateExchangeRelatedQueries = () => {
        queryClient.invalidateQueries({ queryKey: ["products"] });
        queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["sales-report"] });
        queryClient.invalidateQueries({ queryKey: ["exchange-details"] });
    };

    const handleDeleteExchange = async (ex) => {
        const label = ex.exchangeNo || ex.invoiceNo || ex.productName || "this exchange";
        const result = await Swal.fire({
            title: "Delete Exchange Record?",
            html: `<div class="text-sm text-slate-600 space-y-1.5">
                <p>Are you sure you want to delete <strong class="font-mono text-slate-900">${label}</strong>?</p>
                <p class="text-xs text-rose-600">This will remove the exchange record and linked transaction entries.</p>
            </div>`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Yes, delete it",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false
        });

        if (!result.isConfirmed) return;

        const toastId = toast.loading("Deleting exchange record...");
        try {
            await axios.delete(`http://localhost:5000/exchange/${ex._id}`);
            toast.success("Exchange record deleted successfully", { id: toastId });
            invalidateExchangeRelatedQueries();
            refetch();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to delete exchange record", {
                id: toastId
            });
        }
    };

    const handleQuickDeviceStatus = async (ex, targetStatus) => {
        if (!ex?.productId) {
            toast.error("Linked inventory product ID not found");
            return;
        }

        // Require resale price before activating unpriced devices
        if (
            targetStatus === "active" &&
            (Number(ex.targetResalePrice) <= 0 || ex.isResalePriceSet === false)
        ) {
            setActivatingExchange(ex);
            return;
        }

        const actionLabel =
            targetStatus === "active"
                ? "Mark Ready for Sale (Active)"
                : targetStatus === "pending_repair"
                    ? "Mark Pending Repair"
                    : "Deactivate Device";

        const confirmRes = await Swal.fire({
            title: `${actionLabel}?`,
            text: `Update inventory status for "${ex.productName || ex.exchangeNo}" to "${targetStatus.replace("_", " ")}"?`,
            icon: "question",
            showCancelButton: true,
            confirmButtonColor: targetStatus === "active" ? "#10b981" : "#d97706",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Yes, update",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false
        });

        if (!confirmRes.isConfirmed) return;

        const toastId = toast.loading("Updating device status...");
        try {
            const { data } = await axios.patch(`http://localhost:5000/exchanges/${ex._id}`, {
                deviceStatus: targetStatus,
                isPendingRepair: targetStatus === "pending_repair"
            });
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update device status");
            }
            toast.success("Device status updated successfully", { id: toastId });
            invalidateExchangeRelatedQueries();
            refetch();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to update device status", {
                id: toastId
            });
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-200 shrink-0">
                            <ArrowRightLeft size={20} />
                        </span>
                        <span>Exchange &amp; Buyback Records</span>
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Track customer device trade-ins, 1:1 swaps, cash settlements, repair queue, and resale stock.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        title="Refresh exchanges"
                        className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 gap-1.5 shadow-2xs rounded-xl cursor-pointer"
                    >
                        <RefreshCw size={14} className={isFetching ? "animate-spin text-indigo-600" : ""} />
                        <span>Refresh</span>
                    </button>
                    <Link
                        href="/new-exchange"
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none gap-1.5 shadow-sm shadow-indigo-200 rounded-xl"
                    >
                        <Plus size={16} />
                        <span>New Exchange</span>
                    </Link>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Stats Overview (Top KPI Cards) */}
            {/* ------------------------------------------------------------- */}
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            {isFiltered ? "Filtered Exchange Metrics" : "Overall Exchange Overview"}
                        </h2>
                        <span
                            className={`badge badge-xs font-semibold ${
                                isFiltered
                                    ? "bg-indigo-600 text-white border-indigo-600"
                                    : "bg-indigo-50 text-indigo-600 border-indigo-200"
                            }`}
                        >
                            {isFiltered ? "Filtered Dataset" : "Lifetime Totals"}
                        </span>
                    </div>

                    {/* Option Breakdown Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                            Exchange: {filteredStats.optionCounts?.exchange ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            Pay-In: {filteredStats.optionCounts?.payIn ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200/80">
                            Pay-Out: {filteredStats.optionCounts?.payOut ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">
                            Purchase: {filteredStats.optionCounts?.purchase ?? 0}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    {/* 1. Total Exchanges */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                {isFiltered ? "Matched Deals" : "Total Deals"}
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                <FileText size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3 className="text-xl font-extrabold text-slate-900">
                                {filteredStats.totalExchanges}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                {isFiltered
                                    ? `of ${overallStats.totalExchanges} lifetime`
                                    : "all-time transactions"}
                            </p>
                        </div>
                    </div>

                    {/* 2. Trade-In Valuation */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Trade-In Value
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                <Smartphone size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3 className="text-xl font-extrabold text-slate-900">
                                {formatCurrency(filteredStats.totalTradeInValue)}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                Avg: {formatCurrency(filteredStats.avgTradeInValue)}
                            </p>
                        </div>
                    </div>

                    {/* 3. Total Investment */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Investment
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                                <TrendingUp size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3 className="text-xl font-extrabold text-purple-700">
                                {formatCurrency(filteredStats.totalInvestment)}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                Repair: {formatCurrency(filteredStats.totalRepairCost)}
                            </p>
                        </div>
                    </div>

                    {/* 4. Net Cash Flow */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Net Cash Flow
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                <Wallet size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3
                                className={`text-xl font-extrabold ${
                                    filteredStats.netCashFlow >= 0 ? "text-emerald-600" : "text-rose-600"
                                }`}
                            >
                                {filteredStats.netCashFlow > 0 ? "+" : ""}
                                {formatCurrency(filteredStats.netCashFlow)}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                                In: {formatCurrency(filteredStats.totalCashIn)} • Out:{" "}
                                {formatCurrency(filteredStats.totalCashOut)}
                            </p>
                        </div>
                    </div>

                    {/* 5. Total Due */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Unsettled Due
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                                <DollarSign size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3
                                className={`text-xl font-extrabold ${
                                    filteredStats.totalDue > 0 ? "text-rose-600" : "text-slate-900"
                                }`}
                            >
                                {formatCurrency(filteredStats.totalDue)}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                                Cust: {formatCurrency(filteredStats.totalCustomerDue)} • Shop:{" "}
                                {formatCurrency(filteredStats.totalShopDue)}
                            </p>
                        </div>
                    </div>

                    {/* 6. Inbound Device Lifecycle */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs transition-shadow">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Device Queue
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                <Wrench size={16} />
                            </div>
                        </div>
                        <div className="mt-2">
                            <h3 className="text-xl font-extrabold text-slate-900">
                                {filteredStats.activeStockCount}{" "}
                                <span className="text-xs font-semibold text-emerald-600">Active</span>
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                {filteredStats.pendingRepairCount} Repair • {filteredStats.resoldCount} Sold
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Search & Filter Bar */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3.5">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1 min-w-[240px]">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={handleSearchChange}
                            placeholder="Search by Exchange #, Invoice #, Customer, Phone, Device, or IMEI..."
                            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 transition-colors placeholder:text-slate-400"
                        />
                        {searchInput && (
                            <button
                                type="button"
                                onClick={clearSearch}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Date Preset Pills */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                        {DATE_PRESETS.map((preset) => (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleDatePresetChange(preset.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                    datePreset === preset.id
                                        ? "bg-indigo-600 text-white shadow-2xs"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {/* Advanced Filters Toggle & Reset */}
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowAdvancedFilters((prev) => !prev)}
                            className={`btn btn-sm gap-1.5 rounded-xl border cursor-pointer ${
                                showAdvancedFilters || isFiltered
                                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                        >
                            <SlidersHorizontal size={14} />
                            <span>Filters</span>
                            {isFiltered && <span className="w-2 h-2 rounded-full bg-indigo-600" />}
                        </button>

                        {isFiltered && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                title="Reset all filters"
                                className="btn btn-sm btn-ghost text-slate-500 hover:text-rose-600 gap-1 rounded-xl cursor-pointer"
                            >
                                <RotateCcw size={14} />
                                <span className="hidden sm:inline">Reset</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Collapsible Advanced Filters */}
                {showAdvancedFilters && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                        {/* Exchange Type */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Deal Type
                            </label>
                            <select
                                value={optionType}
                                onChange={(e) => {
                                    setOptionType(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {OPTION_TYPES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Settlement Status */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Settlement
                            </label>
                            <select
                                value={paymentStatus}
                                onChange={(e) => {
                                    setPaymentStatus(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {PAYMENT_STATUSES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Payment Method */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Payment Method
                            </label>
                            <select
                                value={paymentMethod}
                                onChange={(e) => {
                                    setPaymentMethod(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {PAYMENT_METHODS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Physical Grade */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Condition Grade
                            </label>
                            <select
                                value={physicalGrade}
                                onChange={(e) => {
                                    setPhysicalGrade(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {PHYSICAL_GRADES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Device Status */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Device Status
                            </label>
                            <select
                                value={deviceStatus}
                                onChange={(e) => {
                                    setDeviceStatus(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                {DEVICE_STATUSES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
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

                        {/* Has IMEI */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Serial / IMEI
                            </label>
                            <select
                                value={hasImei}
                                onChange={(e) => {
                                    setHasImei(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                <option value="all">All Devices</option>
                                <option value="true">IMEI Recorded</option>
                                <option value="false">No IMEI</option>
                            </select>
                        </div>

                        {/* Has Device Issues */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Hardware Issues
                            </label>
                            <select
                                value={hasDeviceIssues}
                                onChange={(e) => {
                                    setHasDeviceIssues(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="select select-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                                <option value="all">All</option>
                                <option value="true">Has Issues</option>
                                <option value="false">No Issues</option>
                            </select>
                        </div>

                        {/* Start Date */}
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

                        {/* End Date */}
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

                        {/* Min Trade-In Amount */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Min Valuation (৳)
                            </label>
                            <input
                                type="number"
                                min="0"
                                value={minAmount}
                                onChange={(e) => {
                                    setMinAmount(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="e.g. 5000"
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        {/* Max Trade-In Amount */}
                        <div>
                            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                                Max Valuation (৳)
                            </label>
                            <input
                                type="number"
                                min="0"
                                value={maxAmount}
                                onChange={(e) => {
                                    setMaxAmount(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="e.g. 150000"
                                className="input input-sm w-full bg-slate-50 border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>
                )}

                {/* Active Filter Chips */}
                {isFiltered && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                        <span className="text-slate-500 font-medium">Applied Filters:</span>
                        {debouncedSearch && (
                            <span className="badge badge-sm bg-indigo-50 text-indigo-700 border-indigo-200 gap-1 font-medium">
                                Search: &quot;{debouncedSearch}&quot;
                                <X size={12} className="cursor-pointer hover:text-indigo-900" onClick={clearSearch} />
                            </span>
                        )}
                        {(startDate || endDate) && (
                            <span className="badge badge-sm bg-violet-50 text-violet-700 border-violet-200 gap-1 font-medium">
                                Date: {startDate || "Start"} to {endDate || "Today"}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-violet-900"
                                    onClick={() => handleDatePresetChange("all")}
                                />
                            </span>
                        )}
                        {optionType !== "all" && (
                            <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 gap-1 font-medium">
                                Type: {OPTION_TYPES.find((o) => o.value === optionType)?.label}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-blue-900"
                                    onClick={() => {
                                        setOptionType("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {paymentStatus !== "all" && (
                            <span className="badge badge-sm bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium capitalize">
                                Settlement: {paymentStatus}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-emerald-900"
                                    onClick={() => {
                                        setPaymentStatus("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {paymentMethod !== "all" && (
                            <span className="badge badge-sm bg-sky-50 text-sky-700 border-sky-200 gap-1 font-medium">
                                Method: {paymentMethod}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-sky-900"
                                    onClick={() => {
                                        setPaymentMethod("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {physicalGrade !== "all" && (
                            <span className="badge badge-sm bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium capitalize">
                                Grade: {physicalGrade}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-amber-900"
                                    onClick={() => {
                                        setPhysicalGrade("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {deviceStatus !== "all" && (
                            <span className="badge badge-sm bg-purple-50 text-purple-700 border-purple-200 gap-1 font-medium">
                                Device: {getDeviceStatusMeta(deviceStatus).label}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-purple-900"
                                    onClick={() => {
                                        setDeviceStatus("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {hasImei !== "all" && (
                            <span className="badge badge-sm bg-slate-100 text-slate-700 border-slate-200 gap-1 font-medium">
                                IMEI: {hasImei === "true" ? "Yes" : "No"}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-slate-900"
                                    onClick={() => {
                                        setHasImei("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {hasDeviceIssues !== "all" && (
                            <span className="badge badge-sm bg-rose-50 text-rose-700 border-rose-200 gap-1 font-medium">
                                Issues: {hasDeviceIssues === "true" ? "Yes" : "No"}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-rose-900"
                                    onClick={() => {
                                        setHasDeviceIssues("all");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                        {(minAmount || maxAmount) && (
                            <span className="badge badge-sm bg-rose-50 text-rose-700 border-rose-200 gap-1 font-medium">
                                Valuation: ৳{minAmount || 0} - ৳{maxAmount || "∞"}
                                <X
                                    size={12}
                                    className="cursor-pointer hover:text-rose-900"
                                    onClick={() => {
                                        setMinAmount("");
                                        setMaxAmount("");
                                        setCurrentPage(1);
                                    }}
                                />
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Exchanges Table */}
            {/* ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="table w-full">
                        <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                                <th className="py-3.5 pl-6">Exchange #</th>
                                <th>Type</th>
                                <th>Customer</th>
                                <th>Trade-In Device</th>
                                <th>Store Device</th>
                                <th className="text-right">Financials</th>
                                <th className="text-center">Status</th>
                                <th className="text-center pr-6">Actions</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100 text-sm">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={8} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <span className="loading loading-spinner loading-md text-indigo-600" />
                                            <p className="text-xs font-medium text-slate-500">
                                                Loading exchange records...
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : isError ? (
                                <tr>
                                    <td colSpan={8} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-3">
                                            <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center text-rose-500">
                                                <AlertCircle size={24} />
                                            </div>
                                            <h3 className="text-base font-semibold text-slate-800">
                                                Failed to load exchange records
                                            </h3>
                                            <p className="text-xs text-slate-500 text-center">
                                                {error?.response?.data?.message ||
                                                    error?.message ||
                                                    "Could not connect to http://localhost:5000/exchanges."}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => refetch()}
                                                className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-xl cursor-pointer"
                                            >
                                                Retry
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : exchanges.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <ArrowRightLeft size={22} />
                                            </div>
                                            <h3 className="text-base font-semibold text-slate-800">
                                                No exchange records found
                                            </h3>
                                            <p className="text-xs text-slate-500 text-center">
                                                {isFiltered
                                                    ? "No exchanges match your active filters or search query. Try resetting filters."
                                                    : "You haven't recorded any device exchanges yet. Click 'New Exchange' to begin."}
                                            </p>
                                            {isFiltered ? (
                                                <button
                                                    type="button"
                                                    onClick={handleResetFilters}
                                                    className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-lg mt-1 cursor-pointer"
                                                >
                                                    Clear All Filters
                                                </button>
                                            ) : (
                                                <Link
                                                    href="/new-exchange"
                                                    className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-xl mt-1"
                                                >
                                                    Process First Exchange
                                                </Link>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                exchanges.map((ex) => {
                                    const exchangeCode =
                                        ex.exchangeNo ||
                                        ex.invoiceNo ||
                                        `EX-${String(ex._id).slice(-6).toUpperCase()}`;
                                    const deviceMeta = getDeviceStatusMeta(ex.deviceStatus);
                                    const targetImei = getImeiText(ex.targetProduct?.selectedImei);
                                    const isSettled = ex.isSettled ?? (Number(ex.totalDue) || 0) <= 0;
                                    const canToggleDeviceStatus =
                                        Boolean(ex.productId) &&
                                        ex.deviceStatus !== "sold" &&
                                        ex.deviceStatus !== "removed";

                                    return (
                                        <tr
                                            key={ex._id}
                                            className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                                            onClick={() => router.push(`/all-exchange/${ex._id}`)}
                                        >
                                            {/* 1. Exchange # & Date */}
                                            <td className="py-4 pl-6 whitespace-nowrap">
                                                <div className="flex flex-col gap-1 items-start">
                                                    <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                                                        {exchangeCode}
                                                    </span>
                                                    <span className="text-[11px] text-slate-500">
                                                        {formatDate(ex.purchaseDate || ex.createdAt)}
                                                    </span>
                                                    {ex.saleInvoiceNo && (
                                                        <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200/80">
                                                            Sale: {ex.saleInvoiceNo}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* 2. Transaction Type */}
                                            <td className="whitespace-nowrap">
                                                <span
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${getOptionBadgeClass(
                                                        ex.optionId
                                                    )}`}
                                                >
                                                    {ex.optionType || "Exchange"}
                                                </span>
                                                <div className="text-[10px] text-slate-400 mt-1 font-medium">
                                                    {ex.cashPaymentMethod || ex.paymentMethod || "Trade-In Credit"}
                                                </div>
                                            </td>

                                            {/* 3. Customer */}
                                            <td className="whitespace-nowrap">
                                                <div className="flex items-center gap-1.5 font-semibold text-slate-800 text-xs">
                                                    <User size={13} className="text-slate-400 shrink-0" />
                                                    <span>{ex.customerName || ex.customer?.name || "Walk-In Customer"}</span>
                                                </div>
                                                {ex.customer?.phone ? (
                                                    <div className="flex items-center gap-1 text-[11px] text-slate-500 font-mono mt-0.5">
                                                        <Phone size={11} className="text-slate-400 shrink-0" />
                                                        <span>{ex.customer.phone}</span>
                                                    </div>
                                                ) : (
                                                    <span className="text-[10px] text-slate-400 italic">No phone</span>
                                                )}
                                            </td>

                                            {/* 4. Trade-In Device (Inbound) */}
                                            <td className="min-w-[220px]">
                                                <div className="flex items-center gap-2.5">
                                                    {ex.productThumbnail ? (
                                                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={customizeImageWidth(ex.productThumbnail, 80)}
                                                                alt={ex.productName || "Device"}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                                            <Smartphone size={18} />
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-900 text-xs sm:text-sm line-clamp-1 group-hover:text-indigo-600 transition-colors">
                                                            {ex.productName || "Used Device"}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                                                            {ex.inboundVariantTitle && (
                                                                <span className="text-slate-500 font-medium">
                                                                    {ex.inboundVariantTitle}
                                                                </span>
                                                            )}
                                                            <span
                                                                className={`px-1.5 py-0.2 rounded border font-semibold uppercase ${getGradeBadgeClass(
                                                                    ex.physicalGrade
                                                                )}`}
                                                            >
                                                                {ex.physicalGrade || "good"}
                                                            </span>
                                                            {ex.batteryHealth ? (
                                                                <span className="inline-flex items-center gap-0.5 text-slate-500 font-medium">
                                                                    <BatteryCharging size={10} className="text-emerald-600" />
                                                                    {ex.batteryHealth}%
                                                                </span>
                                                            ) : null}
                                                            {ex.hasDeviceIssues && (
                                                                <span
                                                                    className="inline-flex items-center gap-0.5 text-rose-600 font-semibold"
                                                                    title={ex.deviceIssuesDetails || "Has hardware issues"}
                                                                >
                                                                    <ShieldAlert size={10} />
                                                                    Issues
                                                                </span>
                                                            )}
                                                        </div>
                                                        {ex.inboundImei1 && (
                                                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                                                IMEI: {ex.inboundImei1}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* 5. Outbound Store Device */}
                                            <td className="min-w-[170px]">
                                                {ex.hasStoreDevice && ex.targetProduct ? (
                                                    <div className="space-y-0.5">
                                                        <div className="font-semibold text-slate-800 text-xs line-clamp-1">
                                                            {ex.targetProduct.name || "Store Device"}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                                            {ex.targetProduct.variantTitle && (
                                                                <span>{ex.targetProduct.variantTitle}</span>
                                                            )}
                                                            <span className="font-mono font-bold text-indigo-700">
                                                                {formatCurrency(ex.storeFinalPrice)}
                                                            </span>
                                                        </div>
                                                        {targetImei && (
                                                            <div className="text-[10px] font-mono text-slate-400">
                                                                IMEI: {targetImei}
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-500">
                                                        Direct Buyback
                                                    </span>
                                                )}
                                            </td>

                                            {/* 6. Financials */}
                                            <td className="text-right whitespace-nowrap">
                                                <div className="text-xs font-bold text-slate-900">
                                                    In: {formatCurrency(ex.tradeInValue)}
                                                </div>
                                                {ex.optionId === 2 && (
                                                    <div className="text-[11px] font-semibold text-emerald-600">
                                                        Cust Paid: +{formatCurrency(ex.customerPaidAmount)}
                                                    </div>
                                                )}
                                                {(ex.optionId === 3 || ex.optionId === 4) && (
                                                    <div className="text-[11px] font-semibold text-rose-600">
                                                        Shop Paid: -{formatCurrency(ex.shopPayoutAmount)}
                                                    </div>
                                                )}
                                                {ex.optionId === 1 && (
                                                    <div className="text-[11px] font-medium text-indigo-600">
                                                        Even Swap (৳0)
                                                    </div>
                                                )}
                                                {Number(ex.targetResalePrice) > 0 && ex.isResalePriceSet !== false ? (
                                                    <div className="text-[10px] text-slate-400">
                                                        Resale: {formatCurrency(ex.targetResalePrice)}
                                                    </div>
                                                ) : (
                                                    <div className="text-[10px] font-semibold text-amber-600">
                                                        Resale: Not Set
                                                    </div>
                                                )}
                                            </td>

                                            {/* 7. Settlement & Device Status */}
                                            <td className="text-center whitespace-nowrap">
                                                <div className="flex flex-col items-center gap-1">
                                                    {isSettled ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            <CheckCircle2 size={10} />
                                                            Settled
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                            Due: {formatCurrency(ex.totalDue)}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${deviceMeta.cls}`}
                                                    >
                                                        {deviceMeta.label}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* 8. Actions */}
                                            <td
                                                className="text-center pr-6 whitespace-nowrap"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <ActionDropdown>
                                                        <li>
                                                            <Link
                                                                href={`/all-exchange/${ex._id}`}
                                                                className="flex items-center gap-2 text-slate-700 hover:text-indigo-600 font-medium"
                                                            >
                                                                <Eye size={14} />
                                                                <span>View Full Details</span>
                                                            </Link>
                                                        </li>
                                                        {!isSettled && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSettlingExchange(ex)}
                                                                    className="flex items-center gap-2 text-rose-600 hover:bg-rose-50 font-semibold"
                                                                >
                                                                    <DollarSign size={14} />
                                                                    <span>Settle Due</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingExchange(ex)}
                                                                className="flex items-center gap-2 text-slate-700 hover:text-amber-600 font-medium"
                                                            >
                                                                <Edit size={14} />
                                                                <span>Edit</span>
                                                            </button>
                                                        </li>
                                                        {canToggleDeviceStatus && ex.deviceStatus !== "active" && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleQuickDeviceStatus(ex, "active")}
                                                                    className="flex items-center gap-2 text-emerald-700 hover:bg-emerald-50 font-medium"
                                                                >
                                                                    <CheckCircle2 size={14} />
                                                                    <span>{ex.deviceStatus === "inactive" ? "Activate Device" : "Mark Ready (Active)"}</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        {canToggleDeviceStatus && ex.deviceStatus === "active" && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleQuickDeviceStatus(ex, "pending_repair")
                                                                    }
                                                                    className="flex items-center gap-2 text-amber-700 hover:bg-amber-50 font-medium"
                                                                >
                                                                    <Wrench size={14} />
                                                                    <span>Mark Pending Repair</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        {canToggleDeviceStatus && ex.deviceStatus !== "inactive" && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleQuickDeviceStatus(ex, "inactive")}
                                                                    className="flex items-center gap-2 text-slate-600 hover:bg-slate-100 font-medium"
                                                                >
                                                                    <Power size={14} />
                                                                    <span>Deactivate Device</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        {ex.productId && ex.deviceStatus !== "removed" && (
                                                            <li>
                                                                <Link
                                                                    href={`/product/${ex.productId}`}
                                                                    className="flex items-center gap-2 text-slate-700 hover:text-indigo-600 font-medium"
                                                                >
                                                                    <Package size={14} />
                                                                    <span>View Inventory Item</span>
                                                                </Link>
                                                            </li>
                                                        )}
                                                        {ex.saleId && (
                                                            <li>
                                                                <Link
                                                                    href={`/sales-report/${ex.saleId}`}
                                                                    className="flex items-center gap-2 text-slate-700 hover:text-indigo-600 font-medium"
                                                                >
                                                                    <FileText size={14} />
                                                                    <span>View Linked Sale</span>
                                                                </Link>
                                                            </li>
                                                        )}
                                                        <li className="border-t border-slate-100 mt-1 pt-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteExchange(ex)}
                                                                className="flex items-center gap-2 text-rose-600 hover:bg-rose-50 font-semibold"
                                                            >
                                                                <Trash2 size={14} />
                                                                <span>Delete Exchange</span>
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
                {!isLoading && exchanges.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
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
                            <span className="font-semibold text-slate-800">{pagination.totalCount}</span>{" "}
                            exchanges
                        </div>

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
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={!pagination.hasPrevPage || isFetching}
                                    className="btn btn-xs bg-white border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Prev</span>
                                </button>
                                <span className="px-2 font-medium text-slate-700">
                                    {pagination.currentPage} / {pagination.totalPages}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
                                    disabled={!pagination.hasNextPage || isFetching}
                                    className="btn btn-xs bg-white border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg disabled:opacity-40 cursor-pointer"
                                >
                                    <span>Next</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Edit Exchange Modal */}
            <EditExchangeModal
                key={editingExchange?._id || "closed"}
                exchange={editingExchange}
                isOpen={Boolean(editingExchange)}
                onClose={() => setEditingExchange(null)}
                onUpdated={async () => {
                    invalidateExchangeRelatedQueries();
                    await refetch();
                }}
            />

            {/* Settle Due Modal */}
            <SettleDueModal
                key={settlingExchange?._id ? `settle-${settlingExchange._id}` : "settle-closed"}
                exchange={settlingExchange}
                isOpen={Boolean(settlingExchange)}
                onClose={() => setSettlingExchange(null)}
                onSettled={async () => {
                    invalidateExchangeRelatedQueries();
                    await refetch();
                }}
            />

            {/* Complete Repair & Activate Modal */}
            <CompleteRepairModal
                key={activatingExchange?._id ? `activate-${activatingExchange._id}` : "activate-closed"}
                exchange={activatingExchange}
                isOpen={Boolean(activatingExchange)}
                onClose={() => setActivatingExchange(null)}
                onCompleted={async () => {
                    invalidateExchangeRelatedQueries();
                    await refetch();
                }}
            />
        </div>
    );
}
