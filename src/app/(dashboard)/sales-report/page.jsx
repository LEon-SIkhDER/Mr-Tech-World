"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import Link from "next/link";
import toast from "react-hot-toast";
import ActionDropdown from "@/Components/ActionDropdown";
import InfoTooltip from "@/Components/InfoTooltip";
import CollectDueModal from "./CollectDueModal";
import EditSaleModal from "./EditSaleModal";
import ReturnSaleModal from "./ReturnSaleModal";
import SaleInvoicePreviewModal from "@/Components/Modals/SaleInvoicePreviewModal";
import showSwal from "@/utils/showSwal";
import { getDhakaPresetRange } from "@/utils/dhakaDate";
import { TrendingUp, Wallet, AlertCircle, Calendar, Search, RotateCcw, FileText, Eye, ChevronLeft, ChevronRight, ShoppingBag, Package, Tag, DollarSign, Filter, X, CheckCircle2, Clock, ArrowUpDown, Download, Printer, SlidersHorizontal, CreditCard, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";

const DATE_PRESETS = [
    { id: "all", label: "All Time" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "last7days", label: "Last 7 Days" },
    { id: "last30days", label: "Last 30 Days" },
    { id: "thisMonth", label: "This Month" },
    { id: "lastMonth", label: "Last Month" },
    { id: "thisYear", label: "This Year" },
    // { id: "custom", label: "Custom Range" }
];

const PAYMENT_METHODS = [
    { value: "all", label: "All Methods" },
    { value: "Cash", label: "Cash" },
    { value: "Card", label: "Card / POS" },
    { value: "bKash", label: "bKash" },
    { value: "Nagad", label: "Nagad" },
    { value: "Rocket", label: "Rocket" },
    { value: "Bank Transfer", label: "Bank Transfer" },
    { value: "Exchange", label: "Exchange" }
];

const PAYMENT_STATUSES = [
    { value: "all", label: "All Statuses" },
    { value: "paid", label: "Paid" },
    { value: "due", label: "Due" }
];

const ORDER_STATUSES = [
    { value: "all", label: "All Orders" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" }
];

const RETURN_STATUSES = [
    { value: "all", label: "All Returns" },
    { value: "none", label: "No Returns" },
    { value: "replaced", label: "Replaced (Warranty)" },
    { value: "partial", label: "Partial Return" },
    { value: "fully_returned", label: "Fully Returned" }
];

const canCustomerReturnSale = (sale) => {
    if (!sale) return false;
    if (sale.isExchange || sale.saleType === "exchange") return false;
    if (String(sale.orderStatus || "").toLowerCase() === "cancelled") return false;

    const items = Array.isArray(sale.items) ? sale.items : [];
    if (items.length === 0) {
        return String(sale.returnStatus || "none").toLowerCase() !== "fully_returned";
    }

    const totalOrigQty = items.reduce((s, it) => s + Math.max(1, Number(it?.quantity) || 1), 0);
    const saleReturns = Array.isArray(sale.returns) ? sale.returns : [];
    if (saleReturns.length > 0) {
        let totalNetRefunded = 0;
        for (const sr of saleReturns) {
            if (!sr) continue;
            if (String(sr.customerAction || "refund").toLowerCase() === "replace") continue;
            const srItems = Array.isArray(sr.items) ? sr.items : [];
            for (const li of srItems) {
                totalNetRefunded += Math.max(0, Number(li?.quantity) || 0);
            }
        }
        return totalOrigQty - totalNetRefunded > 0;
    }

    const totalHeld = items.reduce((s, it) => {
        const orig = Math.max(1, Number(it?.quantity) || 1);
        const netRet = it?.replacedQuantity !== undefined && it?.replacedQuantity !== null
            ? Math.max(0, Number(it.returnedQuantity) || 0)
            : String(it?.lastCustomerAction || "").toLowerCase() === "replace"
              ? 0
              : Math.max(0, Number(it?.returnedQuantity) || 0);
        return s + Math.max(0, orig - netRet);
    }, 0);
    return totalHeld > 0;
};

const PRICE_TYPE_OPTIONS = [
    { value: "all", label: "All Price Types" },
    { value: "mrp", label: "MRP" },
    { value: "retailPrice", label: "Retail Price" }
];

const SORT_OPTIONS = [
    { value: "createdAt-desc", label: "Sale Date: Newest First" },
    { value: "createdAt-asc", label: "Sale Date: Oldest First" },
    { value: "totalPayable-desc", label: "Sold Amount: High to Low" },
    { value: "totalPayable-asc", label: "Sold Amount: Low to High" },
    { value: "dueAmount-desc", label: "Due Amount: High to Low" },
    { value: "totalCartItems-desc", label: "Items Count: High to Low" }
];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export default function SalesReportPage() {
    const queryClient = useQueryClient();
    const [collectDueSale, setCollectDueSale] = useState(null);
    const [editSaleTarget, setEditSaleTarget] = useState(null);
    const [returnSaleTarget, setReturnSaleTarget] = useState(null);
    const [invoicePreviewSale, setInvoicePreviewSale] = useState(null);
    const [deletingSaleId, setDeletingSaleId] = useState(null);

    // -------------------------------------------------------------
    // Filter State
    // -------------------------------------------------------------
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const debounceTimer = useRef(null);

    const [datePreset, setDatePreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [paymentStatus, setPaymentStatus] = useState("all");
    const [paymentMethod, setPaymentMethod] = useState("all");
    const [orderStatus, setOrderStatus] = useState("all");
    const [returnStatus, setReturnStatus] = useState("all");
    const [priceType, setPriceType] = useState("all");
    const [minAmount, setMinAmount] = useState("");
    const [maxAmount, setMaxAmount] = useState("");

    const [sortSetting, setSortSetting] = useState("createdAt-desc");
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    // Debounce search input
    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(val);
            setCurrentPage(1);
        }, 400);
    };

    const clearSearch = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setCurrentPage(1);
    };

    // Apply preset date range (Asia/Dhaka business calendar)
    const handleDatePresetChange = (presetId) => {
        setDatePreset(presetId);
        setCurrentPage(1);
        if (presetId === "custom") return;
        const range = getDhakaPresetRange(presetId);
        if (range) {
            setStartDate(range.startDate);
            setEndDate(range.endDate);
        }
    };

    const handleCustomStartDate = (e) => {
        setStartDate(e.target.value);
        setDatePreset("custom");
        setCurrentPage(1);
    };

    const handleCustomEndDate = (e) => {
        setEndDate(e.target.value);
        setDatePreset("custom");
        setCurrentPage(1);
    };

    // Parse Sort Setting
    const [sortBy, sortOrder] = useMemo(() => {
        const parts = sortSetting.split("-");
        return [parts[0] || "createdAt", parts[1] || "desc"];
    }, [sortSetting]);

    // Check if any filter is active
    const isFiltered = useMemo(() => {
        return (
            Boolean(debouncedSearch.trim()) ||
            Boolean(startDate) ||
            Boolean(endDate) ||
            paymentStatus !== "all" ||
            paymentMethod !== "all" ||
            orderStatus !== "all" ||
            returnStatus !== "all" ||
            priceType !== "all" ||
            Boolean(minAmount) ||
            Boolean(maxAmount) ||
            datePreset !== "all"
        );
    }, [
        debouncedSearch,
        startDate,
        endDate,
        paymentStatus,
        paymentMethod,
        orderStatus,
        returnStatus,
        priceType,
        minAmount,
        maxAmount,
        datePreset
    ]);

    // Reset all filters
    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setDatePreset("all");
        setStartDate("");
        setEndDate("");
        setPaymentStatus("all");
        setPaymentMethod("all");
        setOrderStatus("all");
        setReturnStatus("all");
        setPriceType("all");
        setMinAmount("");
        setMaxAmount("");
        setSortSetting("createdAt-desc");
        setCurrentPage(1);
    };

    // -------------------------------------------------------------
    // TanStack Query: Super Fast Caching & Aggregated Fetching
    // -------------------------------------------------------------
    const queryParams = useMemo(() => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
        if (startDate) params.append("startDate", startDate);
        if (endDate) params.append("endDate", endDate);
        if (paymentStatus !== "all") params.append("paymentStatus", paymentStatus);
        if (paymentMethod !== "all") params.append("paymentMethod", paymentMethod);
        if (orderStatus !== "all") params.append("orderStatus", orderStatus);
        if (returnStatus !== "all") params.append("returnStatus", returnStatus);
        if (priceType !== "all") params.append("priceType", priceType);
        if (minAmount) params.append("minAmount", minAmount);
        if (maxAmount) params.append("maxAmount", maxAmount);
        params.append("page", currentPage);
        params.append("limit", limit);
        params.append("sortBy", sortBy);
        params.append("sortOrder", sortOrder);
        return params.toString();
    }, [
        debouncedSearch,
        startDate,
        endDate,
        paymentStatus,
        paymentMethod,
        orderStatus,
        returnStatus,
        priceType,
        minAmount,
        maxAmount,
        currentPage,
        limit,
        sortBy,
        sortOrder
    ]);

    const {
        data: reportData,
        isLoading,
        refetch
    } = useQuery({
        queryKey: [
            "sales-report",
            {
                search: debouncedSearch,
                startDate,
                endDate,
                datePreset,
                paymentStatus,
                paymentMethod,
                orderStatus,
                returnStatus,
                minAmount,
                maxAmount,
                currentPage,
                limit,
                sortBy,
                sortOrder
            }
        ],
        queryFn: async () => {
            const { data } = await axiosInstance.get(
                `/sales/report?${queryParams}`
            );
            return data;
        },
        placeholderData: keepPreviousData,
        staleTime: 60 * 1000 // Cache for 1 minute
    });

    const sales = useMemo(() => reportData?.sales || [], [reportData?.sales]);
    const filteredStats = reportData?.filteredStats || {
        totalRevenue: 0,
        totalCollection: 0,
        totalDue: 0,
        totalRefundAmount: 0,
        totalSubtotal: 0,
        totalDiscount: 0,
        totalDeliveryFee: 0,
        totalItemsSold: 0,
        totalOrders: 0,
        totalCost: 0,
        totalProfit: 0,
        profitMargin: 0
    };
    const overallStats = reportData?.overallStats || filteredStats;
    const pagination = reportData?.pagination || {
        totalCount: 0,
        totalPages: 1,
        currentPage: 1,
        limit: 10,
        hasNextPage: false,
        hasPrevPage: false
    };

    // Format currency helper
    const fmt = (num) => {
        const val = Number(num) || 0;
        if (val < 0) return `-৳${Math.abs(val).toLocaleString()}`;
        return `৳${val.toLocaleString()}`;
    };

    // Format date helper
    const formatSaleDate = (dateVal) => {
        if (!dateVal) return "—";
        try {
            return format(new Date(dateVal), "dd MMM yyyy, hh:mm a");
        } catch {
            return String(dateVal);
        }
    };

    const handleDeleteSale = async (sale) => {
        if (!sale?._id || deletingSaleId) return;

        const invoiceLabel = sale.invoiceNo ? `Invoice #${sale.invoiceNo}` : "this sale";
        const isExchangeSale = Boolean(
            sale.isExchange || sale.saleType === "exchange" || sale.exchangeId || sale.exchangeNo
        );

        if (isExchangeSale) {
            await showSwal({
                title: "Exchange Sale Cannot Be Deleted Here",
                text: `${invoiceLabel} was created from an exchange. Please delete it from the All Exchanges page so trade-in inventory and exchange records stay in sync.`,
                icon: "warning",
                confirmButtonText: "OK",
                confirmButtonColor: "#2563eb",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        const hasReturns =
            String(sale.returnStatus || "none").toLowerCase() !== "none" ||
            (Array.isArray(sale.returnRecords) && sale.returnRecords.length > 0) ||
            (Array.isArray(sale.returns) && sale.returns.length > 0) ||
            Number(sale.refundAmount) > 0 ||
            Number(sale.cashRefunded) > 0 ||
            (Array.isArray(sale.items) && sale.items.some((it) => Number(it.returnedQuantity) > 0));

        if (hasReturns) {
            await showSwal({
                title: "Cannot Delete Sale with Returns",
                text: `${invoiceLabel} has linked return record(s). Please delete/undo the return(s) from the Returns page first, then delete this sale.`,
                icon: "warning",
                confirmButtonText: "OK",
                confirmButtonColor: "#2563eb",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        const customerName = sale.customer?.name || "Walk-In Customer";
        const result = await showSwal({
            title: `Delete ${invoiceLabel}?`,
            text: `Are you sure you want to permanently delete ${invoiceLabel} (${customerName})? Sold stock and IMEIs will be restored to inventory, and Overview & Sales Report totals will update.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete sale",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        });

        if (!result.isConfirmed) return;

        setDeletingSaleId(sale._id);
        const toastId = toast.loading(`Deleting ${invoiceLabel}...`);
        try {
            const { data: res } = await axiosInstance.delete(`/sale/${encodeURIComponent(sale._id)}`);
            if (res?.success === false) {
                throw new Error(res?.message || "Failed to delete sale");
            }
            toast.success(res?.message || `${invoiceLabel} deleted and inventory restored`, { id: toastId });
            if (sales.length === 1 && currentPage > 1) {
                setCurrentPage((prev) => Math.max(1, prev - 1));
            }
            queryClient.removeQueries({ queryKey: ["sale-details", sale._id] });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] }),
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["exchanges-list"] }),
                queryClient.invalidateQueries({ queryKey: ["exchange-details"] }),
                queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] }),
                queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
            ]);
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || "Failed to delete sale",
                { id: toastId }
            );
        } finally {
            setDeletingSaleId(null);
        }
    };

    return (
        <div className="p-1 sm:p-3 lg:p-5 space-y-6">
            {/* -------------------------------------------------------------
                Page Header
            ------------------------------------------------------------- */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-blue-100">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-200">
                            <TrendingUp size={22} />
                        </div>
                        <div>
                            <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                                Sales Report & Analytics
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                Real-time sales transactions, revenue performance, collection stats, and order tracking
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 self-start md:self-auto">
                    <button type="button" onClick={() => refetch()} className="btn btn-sm bg-white border border-slate-300 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 gap-2 cursor-pointer transition-colors shadow-2xs" title="Refresh data from server">
                        <RotateCcw size={14} className="text-slate-500" />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* -------------------------------------------------------------
                TOP FILTERS SECTION ("all filter options all means all")
            ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                        <Filter size={16} className="text-slate-500" />
                        <span>Filter Sales Transactions</span>
                        {isFiltered && (
                            <button type="button" onClick={handleResetFilters} className="group inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-rose-600 rounded-lg border border-transparent hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 hover:shadow-xs active:scale-95 transition-all cursor-pointer ml-1" title="Clear all filters">
                                <RotateCcw size={12} className="shrink-0 transition-transform group-hover:-rotate-45" />
                                <span>Clear all filters</span>
                            </button>
                        )}
                    </div>
                    <button type="button" onClick={() => setShowAdvancedFilters(!showAdvancedFilters)} className="btn btn-ghost btn-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-semibold gap-1">
                        <SlidersHorizontal size={13} />
                        <span>{showAdvancedFilters ? "Hide Extra Filters" : "More Filters"}</span>
                    </button>
                </div>

                {/* Primary Filter Row: Search & Date Presets */}
                <div className="flex justify-between gap-3 items-center">
                    {/* Live Search */}
                    <div className=" relative w-full max-w-1/2 pr-2">
                        <input type="text" value={searchInput} onChange={handleSearchChange} placeholder="Search by invoice #, customer name, phone, barcode, IMEI..." className="input input-sm h-10 w-full pl-9 pr-8 bg-slate-50 border-slate-300 hover:border-slate-400 rounded-xl text-sm text-slate-900 focus:bg-white focus:border-slate-500 focus:outline-none transition-all placeholder:text-slate-400" />
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        {searchInput && (
                            <button type="button" onClick={clearSearch} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 cursor-pointer">
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Quick Date Presets */}
                    <div className=" flex flex-wrap gap-1.5 items-center shrink-0">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide mr-1">
                            Preset:
                        </span>
                        {DATE_PRESETS.map((p) => {
                            const active = datePreset === p.id;
                            return (
                                <button key={p.id} type="button" onClick={() => handleDatePresetChange(p.id)} className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all cursor-pointer ${active ? "bg-blue-600 text-white border border-blue-600 shadow-sm shadow-blue-200 font-semibold" : "bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200/80"}`}>
                                    {p.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Granular Filters: Date Range, Statuses, Methods, Sort */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-200/80">
                    {/* Start Date */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            From Date
                        </label>
                        <div className="relative">
                            <input type="date" value={startDate} onChange={handleCustomStartDate} className="input input-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors" />
                        </div>
                    </div>

                    {/* End Date */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            To Date
                        </label>
                        <div className="relative">
                            <input type="date" value={endDate} onChange={handleCustomEndDate} className="input input-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors" />
                        </div>
                    </div>

                    {/* Payment Status */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            Payment Status
                        </label>
                        <select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                            {PAYMENT_STATUSES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Payment Method */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            Payment Method
                        </label>
                        <select value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                            {PAYMENT_METHODS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Sort By */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            Sort By
                        </label>
                        <select value={sortSetting} onChange={(e) => { setSortSetting(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                            {SORT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Limit Per Page */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                            Per Page
                        </label>
                        <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                            {PAGE_SIZE_OPTIONS.map((sz) => (
                                <option key={sz} value={sz}>
                                    {sz} per page
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Advanced Collapsible Filters */}
                {showAdvancedFilters && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-3 border-t border-slate-200/80 animate-in fade-in duration-200">
                        {/* Price Type */}
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                Price Type
                            </label>
                            <select value={priceType} onChange={(e) => { setPriceType(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                                {PRICE_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Order Status */}
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                Order Status
                            </label>
                            <select value={orderStatus} onChange={(e) => { setOrderStatus(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                                {ORDER_STATUSES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Return Status */}
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                Return Lifecycle
                            </label>
                            <select value={returnStatus} onChange={(e) => { setReturnStatus(e.target.value); setCurrentPage(1); }} className="select select-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors">
                                {RETURN_STATUSES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Min Total Amount */}
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                Min Sold Amount (৳)
                            </label>
                            <input type="number" min="0" value={minAmount} onChange={(e) => { setMinAmount(e.target.value); setCurrentPage(1); }} placeholder="e.g. 1000" className="input input-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors" />
                        </div>

                        {/* Max Total Amount */}
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                Max Sold Amount (৳)
                            </label>
                            <input type="number" min="0" value={maxAmount} onChange={(e) => { setMaxAmount(e.target.value); setCurrentPage(1); }} placeholder="e.g. 150000" className="input input-sm h-9 w-full bg-slate-50 border-slate-300 hover:border-slate-400 rounded-lg text-xs text-slate-800 focus:bg-white focus:border-slate-500 focus:outline-none transition-colors" />
                        </div>
                    </div>
                )}

                {/* Filter Tags / Active Chips Bar */}
                {isFiltered && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 text-xs">
                        <span className="text-slate-500 font-medium">Applied Filters:</span>
                        {debouncedSearch && (
                            <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 gap-1 font-medium">
                                Search: &quot;{debouncedSearch}&quot;
                                <X size={12} className="cursor-pointer hover:text-blue-900" onClick={clearSearch} />
                            </span>
                        )}
                        {(startDate || endDate) && (
                            <span className="badge badge-sm bg-teal-50 text-teal-700 border-teal-200 gap-1 font-medium">
                                Date: {startDate || "Start"} to {endDate || "Today"}
                                <X size={12} className="cursor-pointer hover:text-teal-900" onClick={() => handleDatePresetChange("all")} />
                            </span>
                        )}
                        {paymentStatus !== "all" && (
                            <span className="badge badge-sm bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium capitalize">
                                Status: {paymentStatus}
                                <X size={12} className="cursor-pointer hover:text-emerald-900" onClick={() => setPaymentStatus("all")} />
                            </span>
                        )}
                        {paymentMethod !== "all" && (
                            <span className="badge badge-sm bg-sky-50 text-sky-700 border-sky-200 gap-1 font-medium">
                                Method: {paymentMethod}
                                <X size={12} className="cursor-pointer hover:text-sky-900" onClick={() => setPaymentMethod("all")} />
                            </span>
                        )}
                        {orderStatus !== "all" && (
                            <span className="badge badge-sm bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium capitalize">
                                Order: {orderStatus}
                                <X size={12} className="cursor-pointer hover:text-amber-900" onClick={() => setOrderStatus("all")} />
                            </span>
                        )}
                        {returnStatus !== "all" && (
                            <span className="badge badge-sm bg-orange-50 text-orange-700 border-orange-200 gap-1 font-medium capitalize">
                                Return: {returnStatus}
                                <X size={12} className="cursor-pointer hover:text-orange-900" onClick={() => setReturnStatus("all")} />
                            </span>
                        )}
                        {priceType !== "all" && (
                            <span className="badge badge-sm bg-amber-50 text-amber-700 border-amber-200 gap-1 font-medium">
                                Price: {priceType === "retailPrice" ? "Retail" : "MRP"}
                                <X size={12} className="cursor-pointer hover:text-amber-900" onClick={() => setPriceType("all")} />
                            </span>
                        )}
                        {(minAmount || maxAmount) && (
                            <span className="badge badge-sm bg-rose-50 text-rose-700 border-rose-200 gap-1 font-medium">
                                Amount: ৳{minAmount || 0} - ৳{maxAmount || "∞"}
                                <X size={12} className="cursor-pointer hover:text-rose-900" onClick={() => { setMinAmount(""); setMaxAmount(""); }} />
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* -------------------------------------------------------------
                DYNAMIC STATS CARDS SECTION
                "by default: total revenue, due revenue, total collection...
                 after filter the stat will be like filtered revenue, filtered due and so on."
            ------------------------------------------------------------- */}
            <div>
                <div className="flex items-center justify-between mb-3 px-1">
                    <div className="flex items-center gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            {isFiltered ? "Filtered Performance Metrics" : "Overall Business Overview"}
                        </h2>
                        {isFiltered ? (
                            <span className="badge badge-xs bg-blue-600 text-white font-medium">
                                Filtered Dataset
                            </span>
                        ) : (
                            <span className="badge badge-xs bg-blue-50 text-blue-600 border-blue-200 font-medium">
                                Lifetime Totals
                            </span>
                        )}
                    </div>
                    {isFiltered && (
                        <span className="text-xs text-slate-400 font-medium">
                            Matching {filteredStats.totalOrders} of {overallStats.totalOrders} all-time sales
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {/* Card 1: Revenue (Total Revenue / Filtered Revenue) */}
                    <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm relative overflow-hidden transition-all hover:border-blue-300 hover:shadow-md hover:shadow-blue-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-blue-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-500">
                                    {isFiltered ? "Filtered Revenue" : "Total Revenue"}
                                </p>
                                <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                                    {fmt(filteredStats.totalRevenue)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered ? `All-Time: ${fmt(overallStats.totalRevenue)}` : "Gross invoiced sales"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0">
                                <TrendingUp size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Total Cost / COGS */}
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm relative overflow-hidden transition-all hover:border-slate-300 hover:shadow-md hover:shadow-slate-100 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-slate-50/80 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <InfoTooltip text="Cost of Goods Sold — total purchase cost of the items sold in these invoices.">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 w-fit">
                                        {isFiltered ? "Filtered Cost (COGS)" : "Total Cost (COGS)"}
                                    </p>
                                </InfoTooltip>
                                <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                                    {fmt(filteredStats.totalCost)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered ? `All-Time: ${fmt(overallStats.totalCost)}` : "Purchase cost of sold items"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                                <ShoppingBag size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 3: Net Profit (Total Net Profit / Filtered Net Profit) */}
                    <div className="bg-white rounded-2xl p-4 border border-teal-100 shadow-sm relative overflow-hidden transition-all hover:border-teal-300 hover:shadow-md hover:shadow-teal-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-teal-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <InfoTooltip text="Net revenue (excluding delivery fees & returns) minus Cost of Goods Sold (COGS).">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-600 w-fit">
                                        {isFiltered ? "Filtered Net Profit" : "Total Net Profit"}
                                    </p>
                                </InfoTooltip>
                                <h3
                                    className={`text-2xl font-black mt-1 tracking-tight ${
                                        (Number(filteredStats.totalProfit) || 0) < 0 ? "text-rose-600" : "text-teal-700"
                                    }`}
                                >
                                    {fmt(filteredStats.totalProfit)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered
                                        ? `All-Time: ${fmt(overallStats.totalProfit)} (${filteredStats.profitMargin ?? 0}%)`
                                        : `Margin: ${filteredStats.profitMargin ?? 0}% on total sales`}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-teal-100 border border-teal-200/80 flex items-center justify-center text-teal-700 shrink-0">
                                <TrendingUp size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Collection (Total Collection / Filtered Collection) */}
                    <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm relative overflow-hidden transition-all hover:border-emerald-300 hover:shadow-md hover:shadow-emerald-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-emerald-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <InfoTooltip text="Actual net cash & digital payments collected after subtracting cash refunds.">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 w-fit">
                                        {isFiltered ? "Filtered Collection" : "Total Collection"}
                                    </p>
                                </InfoTooltip>
                                <h3
                                    className={`text-2xl font-black mt-1 tracking-tight ${
                                        (Number(filteredStats.totalCollection) || 0) < 0 ? "text-rose-600" : "text-slate-900"
                                    }`}
                                >
                                    {fmt(filteredStats.totalCollection)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {Number(filteredStats.totalRefundAmount) > 0
                                        ? `Net after ${fmt(filteredStats.totalRefundAmount)} refunded`
                                        : filteredStats.totalRevenue > 0
                                            ? `${Math.round((filteredStats.totalCollection / filteredStats.totalRevenue) * 100)}% net cash collected`
                                            : "Net cash & digital (after refunds)"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                                <Wallet size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 3: Due (Due Revenue / Filtered Due) */}
                    <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-sm relative overflow-hidden transition-all hover:border-rose-300 hover:shadow-md hover:shadow-rose-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-rose-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
                                    {isFiltered ? "Filtered Due" : "Due Revenue"}
                                </p>
                                <h3 className="text-2xl font-black text-rose-600 mt-1 tracking-tight">
                                    {fmt(filteredStats.totalDue)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered ? `All-Time Due: ${fmt(overallStats.totalDue)}` : "Pending customer balance"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                                <AlertCircle size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 5: Items Sold (Total Items Sold / Filtered Items Sold) */}
                    <div className="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm relative overflow-hidden transition-all hover:border-sky-300 hover:shadow-md hover:shadow-sky-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-sky-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-600">
                                    {isFiltered ? "Filtered Items Sold" : "Total Items Sold"}
                                </p>
                                <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                                    {Number(filteredStats.totalItemsSold).toLocaleString()} Units
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered ? `All-Time: ${overallStats.totalItemsSold} units` : "Total products sold"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-sky-100 border border-sky-200/80 flex items-center justify-center text-sky-700 shrink-0">
                                <Package size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 6: Discounts (Total Discounts / Filtered Discounts) */}
                    <div className="bg-white rounded-2xl p-4 border border-amber-100 shadow-sm relative overflow-hidden transition-all hover:border-amber-300 hover:shadow-md hover:shadow-amber-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-amber-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                                    {isFiltered ? "Filtered Discounts" : "Total Discounts"}
                                </p>
                                <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                                    {fmt(filteredStats.totalDiscount)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    Promotional reductions
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200/80 flex items-center justify-center text-amber-700 shrink-0">
                                <Tag size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Card 7: Refund Amount (Actual Cash Paid Out on Returns) */}
                    <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-sm relative overflow-hidden transition-all hover:border-rose-300 hover:shadow-md hover:shadow-rose-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-rose-50/60 to-transparent pointer-events-none" />
                        <div className="flex items-start justify-between relative">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                                    {isFiltered ? "Filtered Refund Amount" : "Refund Amount"}
                                </p>
                                <h3 className="text-2xl font-black text-rose-600 mt-1 tracking-tight">
                                    {fmt(filteredStats.totalRefundAmount)}
                                </h3>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">
                                    {isFiltered
                                        ? `All-Time: ${fmt(overallStats.totalRefundAmount)}`
                                        : "Cash refunded to customers"}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-200/80 flex items-center justify-center text-rose-600 shrink-0">
                                <RotateCcw size={18} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* -------------------------------------------------------------
                BOTTOM TABLE SECTION: FILTERED SALES WITH PAGINATION & FOOTER SUM
                "in the bottom show a table show filtered sales. from here user can go to the details page of sales.
                 use pagination for the table and in the table footer show the sum of sold amount."
            ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Table Header Bar */}
                <div className="p-4 sm:px-6 sm:py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-slate-900">
                            {isFiltered ? "Filtered Sales Records" : "All Sales Records"}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Showing {(pagination.currentPage - 1) * pagination.limit + (sales.length > 0 ? 1 : 0)} to{" "}
                            {Math.min(pagination.currentPage * pagination.limit, pagination.totalCount)} of{" "}
                            {pagination.totalCount} transactions
                        </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                        <span className="badge badge-sm bg-white border-blue-200 text-blue-700 font-semibold shadow-2xs">
                            Page {pagination.currentPage} of {pagination.totalPages}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider">
                                <th className="text-center w-12">S/N</th>
                                <th>Invoice No</th>
                                <th>Date & Time</th>
                                <th>Customer</th>
                                <th>Items</th>
                                <th className="text-right">Sold Amount</th>
                                <th className="text-right">Net Profit</th>
                                <th className="text-right">Collection</th>
                                <th className="text-right">Due Amount</th>
                                <th className="text-center">Payment Method</th>
                                <th className="text-center">Status</th>
                                <th className="text-center w-28">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={12} className="py-16 text-center text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <span className="loading loading-spinner loading-lg text-blue-600" />
                                            <p className="text-sm font-medium text-slate-600">
                                                Loading sales report data...
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : sales.length === 0 ? (
                                <tr>
                                    <td colSpan={12} className="py-16 text-center text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-400">
                                                <FileText size={28} />
                                            </div>
                                            <p className="text-base font-semibold text-slate-700">
                                                No sales transactions found
                                            </p>
                                            <p className="text-xs text-slate-400 max-w-sm">
                                                {isFiltered
                                                    ? "No transactions match your currently applied filters. Try adjusting your date range or clearing filters."
                                                    : "No sales recorded yet. Process sales in the POS to view records here."}
                                            </p>
                                            {isFiltered && (
                                                <button type="button" onClick={handleResetFilters} className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none mt-1">
                                                    <RotateCcw size={14} /> Clear All Filters
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                sales.map((sale, index) => {
                                    const serialNumber = (pagination.currentPage - 1) * pagination.limit + index + 1;
                                    const itemsList = Array.isArray(sale.items) ? sale.items : [];
                                    const itemsPreview = itemsList
                                        .map((i) => `${i.name || "Item"} (x${i.quantity || 1})`)
                                        .join(", ");

                                    return (
                                        <tr key={sale._id || index} className="hover:bg-blue-500/5 border-b border-slate-100 transition-colors">
                                            {/* S/N */}
                                            <td className="text-center font-medium text-slate-400 text-xs">
                                                {serialNumber}
                                            </td>

                                            {/* Invoice No */}
                                            <td>
                                                <Link href={`/sales-report/${sale._id}`} className="font-bold font-mono text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1.5 transition-colors text-xs sm:text-sm">
                                                    <FileText size={14} className="text-blue-400 shrink-0" />
                                                    <span className="tracking-tight">
                                                        {sale.invoiceNo || "N/A"}
                                                    </span>
                                                </Link>
                                                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                    <span className={`badge badge-xs font-semibold ${(sale.priceType === 'retailPrice' || sale.items?.[0]?.priceType === 'retailPrice') ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                                                        {(sale.priceType === 'retailPrice' || sale.items?.[0]?.priceType === 'retailPrice') ? 'Retail' : 'MRP'}
                                                    </span>
                                                    {sale.returnStatus === "partial" && (
                                                        <span className="badge badge-xs font-semibold bg-amber-50 text-amber-800 border-amber-200">
                                                            Partial Return
                                                        </span>
                                                    )}
                                                    {(sale.returnStatus === "replaced" ||
                                                        ((sale.returnStatus === "fully_returned" || sale.returnStatus === "full") &&
                                                            canCustomerReturnSale(sale))) && (
                                                        <span className="badge badge-xs font-semibold bg-teal-50 text-teal-700 border-teal-200">
                                                            Replaced
                                                        </span>
                                                    )}
                                                    {(sale.returnStatus === "fully_returned" || sale.returnStatus === "full") &&
                                                        !canCustomerReturnSale(sale) && (
                                                        <span className="badge badge-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
                                                            Returned
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Date & Time */}
                                            <td className="text-xs text-slate-600 whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <Clock size={13} className="text-blue-300 shrink-0" />
                                                    <span>{formatSaleDate(sale.saleDate || sale.createdAt)}</span>
                                                </div>
                                            </td>

                                            {/* Customer */}
                                            <td>
                                                <div className="font-semibold text-slate-800 text-xs sm:text-sm leading-tight">
                                                    {sale.customer?.name || "Walk-In Customer"}
                                                </div>
                                                {sale.customer?.phone ? (
                                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                                        {sale.customer.phone}
                                                    </div>
                                                ) : (
                                                    <span className="text-[10px] text-slate-400 italic">No phone</span>
                                                )}
                                            </td>

                                            {/* Items */}
                                            <td>
                                                <div className="tooltip tooltip-top cursor-help" data-tip={itemsPreview || "No item details"}>
                                                    <span className="badge badge-sm bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700 font-medium min-w-[60px]">
                                                        {sale.totalCartItems || itemsList.length}{" "}
                                                        {(sale.totalCartItems || itemsList.length) === 1
                                                            ? "item"
                                                            : "items"}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Sold Amount */}
                                            <td className="text-right font-extrabold text-slate-900 text-sm">
                                                {fmt(sale.totalPayable)}
                                            </td>

                                            {/* Net Profit */}
                                            <td className="text-right font-bold text-xs sm:text-sm">
                                                {Number(sale.grossProfit) > 0 ? (
                                                    <span className="text-teal-700">{fmt(sale.grossProfit)}</span>
                                                ) : Number(sale.grossProfit) < 0 ? (
                                                    <span className="text-rose-600">{fmt(sale.grossProfit)}</span>
                                                ) : (
                                                    <span className="text-slate-400">৳0</span>
                                                )}
                                            </td>

                                            {/* Collection / Net Cash Collected */}
                                            <td className="text-right text-xs sm:text-sm">
                                                {(() => {
                                                    const cashRefunded = Number(
                                                        sale.effectiveCashRefunded ?? sale.cashRefunded ?? sale.refundAmount ?? 0
                                                    ) || 0;
                                                    const grossCash = sale.grossCashCollected !== undefined
                                                        ? Number(sale.grossCashCollected) || 0
                                                        : (Number(sale.paidAmount) || 0);
                                                    const netCol = sale.netCollection !== undefined
                                                        ? Number(sale.netCollection) || 0
                                                        : Math.round((grossCash - cashRefunded) * 100) / 100;
                                                    const exchangeApplied = (sale.isExchange || sale.saleType === "exchange")
                                                        ? Math.max(0, Math.round(((Number(sale.paidAmount) || 0) - grossCash) * 100) / 100)
                                                        : 0;

                                                    return (
                                                        <div>
                                                            <span
                                                                className={`font-semibold ${
                                                                    netCol > 0
                                                                        ? "text-emerald-700"
                                                                        : netCol < 0
                                                                            ? "text-rose-600 font-bold"
                                                                            : "text-slate-400"
                                                                }`}
                                                            >
                                                                {fmt(netCol)}
                                                            </span>
                                                            {cashRefunded > 0 && (
                                                                <div className="text-[10px] text-rose-500 font-medium whitespace-nowrap">
                                                                    Paid {fmt(grossCash)} • Ref -{fmt(cashRefunded)}
                                                                </div>
                                                            )}
                                                            {cashRefunded === 0 && exchangeApplied > 0 && (
                                                                <div className="text-[10px] text-teal-600 font-medium whitespace-nowrap">
                                                                    +{fmt(exchangeApplied)} exchange
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>

                                            {/* Due Amount */}
                                            <td className="text-right font-semibold text-xs sm:text-sm">
                                                {Number(sale.dueAmount) > 0 ? (
                                                    <span className="text-rose-600 font-bold">
                                                        {fmt(sale.dueAmount)}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">৳0</span>
                                                )}
                                            </td>

                                            {/* Payment Method */}
                                            <td className="text-center">
                                                <span className="badge badge-sm bg-sky-50 text-sky-700 border-sky-200 font-medium min-w-[60px]">
                                                    {sale.paymentMethod || "Cash"}
                                                </span>
                                            </td>

                                            {/* Status: Paid or Due */}
                                            <td className="text-center">
                                                {sale.paymentStatus === "paid" ? (
                                                    <span className="badge badge-sm bg-emerald-100 text-emerald-700 font-bold border-emerald-300 min-w-11.25">
                                                        Paid
                                                    </span>
                                                ) : (
                                                    <span className="badge badge-sm bg-rose-100 text-rose-700 font-bold border-rose-300 min-w-11.25">
                                                        Due
                                                    </span>
                                                )}
                                            </td>

                                            {/* Actions -> Dropdown Menu */}
                                            <td
                                                className="text-center"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <ActionDropdown>
                                                    <li>
                                                        <Link
                                                            href={`/sales-report/${sale._id}`}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium whitespace-nowrap"
                                                        >
                                                            <Eye size={14} aria-hidden="true" />
                                                            <span>View Details</span>
                                                        </Link>
                                                    </li>
                                                    {!sale.isExchange &&
                                                        sale.saleType !== "exchange" &&
                                                        !sale.exchangeId &&
                                                        !sale.exchangeNo &&
                                                        String(sale.orderStatus || "").toLowerCase() !== "cancelled" && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditSaleTarget(sale)}
                                                                    className="flex items-center gap-2 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                                >
                                                                    <Pencil size={14} aria-hidden="true" />
                                                                    <span>Edit Sale</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => setInvoicePreviewSale(sale)}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                        >
                                                            <Printer size={14} aria-hidden="true" />
                                                            <span>Print Invoice</span>
                                                        </button>
                                                    </li>
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => setInvoicePreviewSale(sale)}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                        >
                                                            <Download size={14} aria-hidden="true" />
                                                            <span>Download Invoice</span>
                                                        </button>
                                                    </li>
                                                    {Number(sale.dueAmount) > 0 && (
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setCollectDueSale(sale)}
                                                                className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                            >
                                                                <CreditCard size={14} aria-hidden="true" />
                                                                <span>Collect Due</span>
                                                            </button>
                                                        </li>
                                                    )}
                                                    {canCustomerReturnSale(sale) && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setReturnSaleTarget(sale)}
                                                                    className="flex items-center gap-2 py-2 text-amber-700 hover:bg-amber-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                                >
                                                                    <RotateCcw size={14} aria-hidden="true" />
                                                                    <span>Return Sale</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                    <li className="mt-0.5 pt-0.5 border-t border-slate-200">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteSale(sale)}
                                                            disabled={deletingSaleId === sale._id}
                                                            className="flex items-center gap-2 py-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50 rounded-lg font-medium w-full text-left cursor-pointer whitespace-nowrap"
                                                        >
                                                            <Trash2 size={14} aria-hidden="true" />
                                                            <span>{deletingSaleId === sale._id ? "Deleting..." : "Delete Sale"}</span>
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

                {/* -------------------------------------------------------------
                    PAGINATION & TOTALS FOOTER
                ------------------------------------------------------------- */}
                <div className="p-4 border-t border-slate-200 bg-slate-50/60 flex flex-col lg:flex-row items-center justify-between gap-3 text-xs">
                    <div className="text-slate-500 font-medium text-center sm:text-left">
                        Showing{" "}
                        <span className="font-bold text-slate-800">
                            {(pagination.currentPage - 1) * pagination.limit + (sales.length > 0 ? 1 : 0)}
                        </span>{" "}
                        to{" "}
                        <span className="font-bold text-slate-800">
                            {Math.min(pagination.currentPage * pagination.limit, pagination.totalCount)}
                        </span>{" "}
                        of <span className="font-bold text-slate-800">{pagination.totalCount}</span> total sales
                    </div>

                    {/* Grand Totals Summary */}
                    {/* {sales.length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 px-3.5 py-1.5 bg-white border border-blue-200 rounded-xl text-xs shadow-sm">
                            <span className="font-bold text-blue-700 uppercase tracking-wide text-[11px]">
                                {isFiltered ? "Filtered Grand Total:" : "All-Time Grand Total:"}
                            </span>
                            <span className="font-extrabold text-slate-900">
                                Sold: {fmt(filteredStats.totalRevenue)}
                            </span>
                            <span className="text-blue-200">•</span>
                            <span className="font-bold text-emerald-700">
                                Paid: {fmt(filteredStats.totalCollection)}
                            </span>
                            <span className="text-blue-200">•</span>
                            <span className="font-bold text-rose-600">
                                Due: {fmt(filteredStats.totalDue)}
                            </span>
                            <span className="text-blue-200">•</span>
                            <span className="font-semibold text-slate-500">
                                {filteredStats.totalOrders} Invoices Total
                            </span>
                        </div>
                    )} */}

                    <div className="flex items-center gap-1.5">
                        {/* Prev Page Button */}
                        <button type="button" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={!pagination.hasPrevPage} className="btn btn-xs bg-white border-blue-200 hover:bg-blue-600 hover:text-white hover:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 gap-1 font-semibold text-blue-600 shadow-2xs transition-all">
                            <ChevronLeft size={14} />
                            <span>Previous</span>
                        </button>

                        {/* Page Numbers */}
                        <div className="join">
                            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
                                .filter((pageNumber) => {
                                    // Window around current page
                                    const cur = pagination.currentPage;
                                    const tot = pagination.totalPages;
                                    return (
                                        pageNumber === 1 ||
                                        pageNumber === tot ||
                                        (pageNumber >= cur - 1 && pageNumber <= cur + 1)
                                    );
                                })
                                .map((pageNumber, idx, arr) => {
                                    const isPrevEllipsis = idx > 0 && pageNumber - arr[idx - 1] > 1;
                                    return (
                                        <React.Fragment key={pageNumber}>
                                            {isPrevEllipsis && (
                                                <button type="button" disabled className="join-item btn btn-xs btn-disabled bg-white text-slate-400 border-slate-200">
                                                    ...
                                                </button>
                                            )}
                                            <button type="button" onClick={() => setCurrentPage(pageNumber)} className={`join-item btn btn-xs ${pageNumber === pagination.currentPage ? "bg-blue-600 text-white font-bold border-blue-600 shadow-sm shadow-blue-200" : "bg-white hover:bg-blue-50 hover:text-blue-700 text-slate-700 border-slate-200"}`}>
                                                {pageNumber}
                                            </button>
                                        </React.Fragment>
                                    );
                                })}
                        </div>

                        {/* Next Page Button */}
                        <button type="button" onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))} disabled={!pagination.hasNextPage} className="btn btn-xs bg-white border-blue-200 hover:bg-blue-600 hover:text-white hover:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 gap-1 font-semibold text-blue-600 shadow-2xs transition-all">
                            <span>Next</span>
                            <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            </div>

            <CollectDueModal
                key={collectDueSale?._id || "closed"}
                sale={collectDueSale}
                isOpen={Boolean(collectDueSale)}
                onClose={() => setCollectDueSale(null)}
                onCollected={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                        queryClient.invalidateQueries({ queryKey: ["exchanges-list"] }),
                        queryClient.invalidateQueries({ queryKey: ["exchange-details"] }),
                    ]);
                }}
            />

            <EditSaleModal
                key={editSaleTarget?._id ? `edit-${editSaleTarget._id}` : "edit-closed"}
                sale={editSaleTarget}
                isOpen={Boolean(editSaleTarget)}
                onClose={() => setEditSaleTarget(null)}
                onUpdated={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                    ]);
                }}
            />

            <ReturnSaleModal
                key={returnSaleTarget?._id ? `ret-${returnSaleTarget._id}` : "ret-closed"}
                sale={returnSaleTarget}
                isOpen={Boolean(returnSaleTarget)}
                onClose={() => setReturnSaleTarget(null)}
                onReturned={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                        queryClient.invalidateQueries({ queryKey: ["products"] }),
                        queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                        queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                    ]);
                }}
            />

            <SaleInvoicePreviewModal
                isOpen={Boolean(invoicePreviewSale)}
                sale={invoicePreviewSale}
                onClose={() => setInvoicePreviewSale(null)}
            />
        </div>
    );
}
