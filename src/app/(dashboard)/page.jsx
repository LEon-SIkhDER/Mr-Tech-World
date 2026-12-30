"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import InfoTooltip from "@/Components/InfoTooltip";
import Link from "next/link";
import Image from "next/image";
import {
    TrendingUp,
    TrendingDown,
    Wallet,
    CheckCircle2,
    Package,
    FileText,
    AlertTriangle,
    RotateCcw,
    Calendar,
    ChevronRight,
    ArrowUpRight,
    ArrowDownRight,
    Minus,
    ScanBarcode,
    ShoppingBag,
    Layers,
    DollarSign,
    Eye,
    Plus,
    Clock,
    AlertCircle,
    ArrowRight,
    LayoutDashboard,
    ShieldAlert,
    ExternalLink
} from "lucide-react";
import { format } from "date-fns";
import customizeImageWidth from "@/app/lib/customizeImageWidth";

export default function OverviewPage() {
    // -------------------------------------------------------------
    // State: Timeframe (days) & Optional Target Date
    // -------------------------------------------------------------
    const [selectedDays, setSelectedDays] = useState(7);
    const [selectedDate, setSelectedDate] = useState("");
    const [hoveredPointIndex, setHoveredPointIndex] = useState(null);
    const chartContainerRef = useRef(null);
    const [chartWidth, setChartWidth] = useState(720);

    useEffect(() => {
        const el = chartContainerRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;

        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            const nextWidth = Math.max(320, Math.round(entry.contentRect.width));
            setChartWidth((prev) => (prev === nextWidth ? prev : nextWidth));
        });

        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // -------------------------------------------------------------
    // TanStack Query: Fetch Light-Speed Aggregated Overview Data
    // -------------------------------------------------------------
    const {
        data: overviewData,
        isLoading,
        refetch,
        isError,
        error
    } = useQuery({
        queryKey: ["overview-dashboard", selectedDays, selectedDate],
        queryFn: async () => {
            const params = new URLSearchParams();
            params.set("days", selectedDays);
            if (selectedDate) {
                params.set("date", selectedDate);
            }
            const { data } = await axiosInstance.get(`/overview?${params.toString()}`);
            return data;
        },
        placeholderData: keepPreviousData,
        refetchInterval: 30000, // Background refresh every 30s
        staleTime: 10000
    });

    // -------------------------------------------------------------
    // Extract Overview Data Facets (with resilient fallbacks for all contract shapes)
    // -------------------------------------------------------------
    const todayStats = overviewData?.todayStats || {
        todaySales: 0,
        todayRefund: 0,
        todayReturnedUnits: 0,
        todayProfit: 0,
        profitMargin: 0,
        todayCollection: 0,
        dueCollection: 0,
        soldUnits: 0,
        uniqueProductsSold: 0,
        yesterdaySales: 0,
        yesterdayRefund: 0,
        yesterdayProfit: 0,
        yesterdayCollection: 0,
        yesterdayDueCollection: 0,
        yesterdaySoldUnits: 0,
        yesterdayUniqueProductsSold: 0,
        percentageChanges: {
            sales: { change: 0, direction: "flat", formatted: "0%" },
            refund: { change: 0, direction: "flat", formatted: "0%" },
            profit: { change: 0, direction: "flat", formatted: "0%" },
            collection: { change: 0, direction: "flat", formatted: "0%" },
            dueCollection: { change: 0, direction: "flat", formatted: "0%" },
            soldUnits: { change: 0, direction: "flat", formatted: "0%" },
            uniqueProductsSold: { change: 0, direction: "flat", formatted: "0%" }
        }
    };

    const salesTrend = useMemo(() => {
        const raw = overviewData?.salesTrend || {};
        const summary = raw.summary || {
            totalRevenue: raw.totalRevenue ?? 0,
            totalProfit: raw.totalProfit ?? 0,
            dailyAverage: raw.dailyAverage ?? 0,
            dailyAvgProfit: raw.dailyAvgProfit ?? 0,
            profitMargin: raw.profitMargin ?? 0,
            peakDay: raw.peakDay || { date: "", label: "N/A", sales: 0 }
        };
        return {
            ...raw,
            summary,
            points: Array.isArray(raw.points) ? raw.points : []
        };
    }, [overviewData?.salesTrend]);

    const todaySoldProducts = useMemo(() => {
        const raw = overviewData?.todaySoldProducts || {};
        const items = Array.isArray(raw.items)
            ? raw.items
            : Array.isArray(raw.products)
                ? raw.products
                : [];
        return {
            items,
            summary: raw.summary || {
                totalUnitsSold: items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0),
                uniqueProductLines: new Set(items.map((it) => it.productId || it.name)).size,
                totalRevenue: items.reduce((acc, it) => acc + (Number(it.total) || 0), 0)
            }
        };
    }, [overviewData?.todaySoldProducts]);

    const topSellingProducts = useMemo(() => {
        if (Array.isArray(overviewData?.topSellingProducts)) return overviewData.topSellingProducts;
        if (Array.isArray(overviewData?.overall?.topSellingProducts)) return overviewData.overall.topSellingProducts;
        return [];
    }, [overviewData]);

    const recentInvoices = useMemo(() => {
        if (Array.isArray(overviewData?.recentInvoices)) return overviewData.recentInvoices;
        if (Array.isArray(overviewData?.overall?.recentInvoices)) return overviewData.overall.recentInvoices;
        return [];
    }, [overviewData]);

    const actionRequired = useMemo(() => {
        if (Array.isArray(overviewData?.actionRequired)) return overviewData.actionRequired;
        if (Array.isArray(overviewData?.actionRequired?.alerts)) return overviewData.actionRequired.alerts;
        if (Array.isArray(overviewData?.overall?.actionRequired?.alerts)) return overviewData.overall.actionRequired.alerts;
        if (Array.isArray(overviewData?.overall?.actionRequired)) return overviewData.overall.actionRequired;
        return [];
    }, [overviewData]);

    const storeSummary = useMemo(() => {
        const raw = overviewData?.storeSummary || overviewData?.overall?.storeSummary || {};
        return {
            catalogProducts: raw.catalogProducts ?? raw.totalCatalogProducts ?? 0,
            warehouseUnits: raw.warehouseUnits ?? raw.totalStockUnits ?? 0,
            totalCategories: raw.totalCategories ?? 0,
            totalSuppliers: raw.totalSuppliers ?? 0,
            lifetimeRevenue: raw.lifetimeRevenue ?? 0,
            lifetimeCollection: raw.lifetimeCollection ?? raw.lifetimePaid ?? 0,
            lifetimeDue: raw.lifetimeDue ?? 0,
            lifetimeOrders: raw.lifetimeOrders ?? 0
        };
    }, [overviewData]);

    // Currency Formatter
    const fmt = (num) => {
        const val = Number(num) || 0;
        if (val < 0) return `-৳${Math.abs(val).toLocaleString()}`;
        return `৳${val.toLocaleString()}`;
    };

    // Safe image URL resolver (handles string and object shapes)
    const resolveImageUrl = (img) => {
        if (!img) return null;
        const url = typeof img === "string" ? img : img?.url;
        if (!url || typeof url !== "string" || url.trim() === "") return null;
        if (url.includes("/image/upload/")) {
            return customizeImageWidth(url, 72);
        }
        return url;
    };

    // Helper for rendering Day-over-Day Trend Badge
    const renderTrendBadge = (pctObj) => {
        const { direction = "flat", formatted = "0%" } = pctObj || {};
        if (direction === "up") {
            return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                    <TrendingUp size={12} className="text-emerald-600" />
                    <span>{formatted} vs yesterday</span>
                </span>
            );
        }
        if (direction === "down") {
            return (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200/80 px-2 py-0.5 rounded-md">
                    <TrendingDown size={12} className="text-rose-600" />
                    <span>{formatted} vs yesterday</span>
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                <Minus size={12} className="text-slate-400" />
                <span>0% vs yesterday</span>
            </span>
        );
    };

    // -------------------------------------------------------------
    // SVG Chart Geometry Calculations
    // -------------------------------------------------------------
    const chartPoints = useMemo(() => salesTrend.points || [], [salesTrend.points]);
    const maxSalesValue = useMemo(() => {
        if (!chartPoints.length) return 1000;
        const highest = Math.max(...chartPoints.map((p) => Math.max(Number(p.sales) || 0, Number(p.collection) || 0)));
        return highest > 0 ? highest * 1.15 : 1000;
    }, [chartPoints]);

    const chartHeight = 224;
    const paddingLeft = 38;
    const paddingRight = 18;
    const paddingY = 24;

    const coordinates = useMemo(() => {
        if (!chartPoints.length) return [];
        return chartPoints.map((pt, index) => {
            const x =
                chartPoints.length === 1
                    ? chartWidth / 2
                    : paddingLeft +
                      (index / (chartPoints.length - 1)) *
                          (chartWidth - paddingLeft - paddingRight);
            const salesVal = Number(pt.sales) || 0;
            const collectionVal = Number(pt.collection) || 0;
            const ySales = chartHeight - paddingY - (salesVal / maxSalesValue) * (chartHeight - paddingY * 2);
            const yCollection = chartHeight - paddingY - (collectionVal / maxSalesValue) * (chartHeight - paddingY * 2);
            return {
                ...pt,
                x,
                ySales,
                yCollection
            };
        });
    }, [chartPoints, maxSalesValue, chartWidth]);

    // Build SVG smooth path strings
    const { salesPathD, salesAreaD, collectionPathD } = useMemo(() => {
        if (!coordinates.length) {
            return { salesPathD: "", salesAreaD: "", collectionPathD: "" };
        }
        if (coordinates.length === 1) {
            const pt = coordinates[0];
            return {
                salesPathD: `M ${pt.x - 20} ${pt.ySales} L ${pt.x + 20} ${pt.ySales}`,
                salesAreaD: `M ${pt.x - 20} ${pt.ySales} L ${pt.x + 20} ${pt.ySales} L ${pt.x + 20} ${chartHeight - paddingY} L ${pt.x - 20} ${chartHeight - paddingY} Z`,
                collectionPathD: `M ${pt.x - 20} ${pt.yCollection} L ${pt.x + 20} ${pt.yCollection}`
            };
        }

        // Build path using Catmull-Rom or smooth Bezier approximation
        let sPath = `M ${coordinates[0].x} ${coordinates[0].ySales}`;
        let cPath = `M ${coordinates[0].x} ${coordinates[0].yCollection}`;

        for (let i = 0; i < coordinates.length - 1; i++) {
            const p0 = coordinates[i];
            const p1 = coordinates[i + 1];
            const midX = (p0.x + p1.x) / 2;
            sPath += ` C ${midX} ${p0.ySales}, ${midX} ${p1.ySales}, ${p1.x} ${p1.ySales}`;
            cPath += ` C ${midX} ${p0.yCollection}, ${midX} ${p1.yCollection}, ${p1.x} ${p1.yCollection}`;
        }

        const firstPt = coordinates[0];
        const lastPt = coordinates[coordinates.length - 1];
        const baseY = chartHeight - paddingY;
        const sArea = `${sPath} L ${lastPt.x} ${baseY} L ${firstPt.x} ${baseY} Z`;

        return { salesPathD: sPath, salesAreaD: sArea, collectionPathD: cPath };
    }, [coordinates]);

    // Currently hovered data point (default to last point if none hovered)
    const activePoint =
        hoveredPointIndex !== null && coordinates[hoveredPointIndex]
            ? coordinates[hoveredPointIndex]
            : coordinates[coordinates.length - 1] || null;

    return (
        <div className="p-1 sm:p-2 lg:p-4 space-y-6 ">
            {/* -------------------------------------------------------------
                Top Header: Welcome & Quick Control Actions
            ------------------------------------------------------------- */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-blue-100">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-200">
                            <LayoutDashboard size={22} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                                    Store Overview & Live Analytics
                                </h1>
                                <span className="badge badge-sm bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Live Data
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                Real-time executive dashboard for sales performance, cash flow, stock alerts, and store velocity
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                    {/* Optional Date Picker for historical audit */}
                    <div className="relative">
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="input input-sm h-9 bg-white border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:border-blue-500 focus:outline-none cursor-pointer"
                            title="Filter overview by target date"
                        />
                    </div>
                    {selectedDate && (
                        <button
                            type="button"
                            onClick={() => setSelectedDate("")}
                            className="btn btn-sm h-9 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-xl text-xs font-semibold"
                            title="Reset to today"
                        >
                            Today
                        </button>
                    )}

                    {/* Refresh Button */}
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm h-9 bg-white border border-slate-300 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 rounded-xl gap-1.5 cursor-pointer transition-colors shadow-2xs"
                        title="Refresh live data"
                    >
                        <RotateCcw size={14} className="text-slate-500" />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>

                    {/* New POS Sale Action */}
                    <Link
                        href="/pos"
                        className="btn btn-sm h-9 bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl shadow-sm shadow-blue-200 gap-1.5 px-3.5 cursor-pointer font-semibold"
                    >
                        <ScanBarcode size={16} />
                        <span>Open POS</span>
                    </Link>
                </div>
            </div>

            {/* Error Banner */}
            {isError && (
                <div className="alert alert-error rounded-2xl shadow-sm p-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <AlertTriangle className="text-white" size={20} />
                        <span className="text-xs sm:text-sm font-medium text-white">
                            Unable to load overview data: {error?.message || "Server connection failed"}. Please check your backend.
                        </span>
                    </div>
                    <button onClick={() => refetch()} className="btn btn-xs btn-outline text-white hover:bg-white hover:text-rose-600">
                        Retry
                    </button>
                </div>
            )}

            {/* -------------------------------------------------------------
                ROW 1: 5 Daily Operational Stat Cards (with Day-over-Day %)
                Order:
                1st: Today's Sales
                2nd: Today's Collection
                3rd: Due Collection
                4th: Sold Units
                5th: Count of Different Products Sold Today
            ------------------------------------------------------------- */}
            <div>
                <div className="flex items-center justify-between mb-3 px-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Clock size={14} className="text-blue-600" />
                        <span>Today&apos;s Performance &amp; Cash Flow</span>
                        <span className="text-slate-400 font-normal">
                            ({overviewData?.date || format(new Date(), "yyyy-MM-dd")})
                        </span>
                    </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    {/* Card 1: Today's Sales */}
                    <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm relative overflow-hidden transition-all hover:border-blue-300 hover:shadow-md hover:shadow-blue-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-blue-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/60">
                                        Sales
                                    </span>
                                    <h3 className="text-2xl lg:text-3xl font-black text-slate-900 mt-2 tracking-tight">
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-blue-600" />
                                        ) : (
                                            fmt(todayStats.todaySales)
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Gross invoiced sales today
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                                    <DollarSign size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-blue-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.sales)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {fmt(todayStats.yesterdaySales)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 1B: Today's Refund Amount (Actual Cash Paid Out) */}
                    <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-sm relative overflow-hidden transition-all hover:border-rose-300 hover:shadow-md hover:shadow-rose-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-rose-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200/60">
                                        Refund Amount
                                    </span>
                                    <h3 className="text-2xl lg:text-3xl font-black text-rose-600 mt-2 tracking-tight">
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-rose-600" />
                                        ) : (
                                            fmt(todayStats.todayRefund)
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        {Number(todayStats.todayReturnedUnits) > 0
                                            ? `${todayStats.todayReturnedUnits} returned ${todayStats.todayReturnedUnits === 1 ? "unit" : "units"} paid out`
                                            : "Cash refunded on returns"}
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                                    <RotateCcw size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-rose-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.refund)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {fmt(todayStats.yesterdayRefund)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Today's Net Profit */}
                    <div className="bg-white rounded-2xl p-4 border border-teal-100 shadow-sm relative overflow-hidden transition-all hover:border-teal-300 hover:shadow-md hover:shadow-teal-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-teal-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <InfoTooltip text="Realized profit from today's sales minus item purchase cost, plus any return or supplier settlement adjustments booked today.">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200/60">
                                            Net Profit
                                        </span>
                                    </InfoTooltip>
                                    <h3
                                        className={`text-2xl lg:text-3xl font-black mt-2 tracking-tight ${(Number(todayStats.todayProfit) || 0) < 0 ? "text-rose-600" : "text-teal-700"
                                            }`}
                                    >
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-teal-600" />
                                        ) : (
                                            fmt(todayStats.todayProfit)
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Margin: {todayStats.profitMargin ?? 0}% on today&apos;s sales
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                                    <TrendingUp size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-teal-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.profit)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {fmt(todayStats.yesterdayProfit)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Today's Collection */}
                    <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm relative overflow-hidden transition-all hover:border-emerald-300 hover:shadow-md hover:shadow-emerald-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-emerald-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <InfoTooltip text="Actual net cash & digital payments received today (today's sales + old due recovered minus cash refunds paid out).">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                                            Collection
                                        </span>
                                    </InfoTooltip>
                                    <h3
                                        className={`text-2xl lg:text-3xl font-black mt-2 tracking-tight ${(Number(todayStats.todayCollection) || 0) < 0 ? "text-rose-600" : "text-slate-900"}`}
                                    >
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-emerald-600" />
                                        ) : (
                                            fmt(todayStats.todayCollection)
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Net cash &amp; digital (after refunds)
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                                    <Wallet size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-emerald-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.collection)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {fmt(todayStats.yesterdayCollection)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 3: Due Collection */}
                    <div className="bg-white rounded-2xl p-4 border border-amber-100 shadow-sm relative overflow-hidden transition-all hover:border-amber-300 hover:shadow-md hover:shadow-amber-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-amber-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <InfoTooltip text="Payments collected today toward older unpaid customer invoices (already counted inside Collection).">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
                                            Due Recovery
                                        </span>
                                    </InfoTooltip>
                                    <h3 className="text-2xl lg:text-3xl font-black text-slate-900 mt-2 tracking-tight">
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-amber-600" />
                                        ) : (
                                            fmt(todayStats.dueCollection)
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Collected from past unpaid dues
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                                    <CheckCircle2 size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-amber-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.dueCollection)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {fmt(todayStats.yesterdayDueCollection)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Card 4: Sold Units */}
                    <div className="bg-white rounded-2xl p-4 border border-sky-100 shadow-sm relative overflow-hidden transition-all hover:border-sky-300 hover:shadow-md hover:shadow-sky-50 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-sky-50/60 to-transparent pointer-events-none" />
                        <div className="relative flex flex-col justify-between h-full">
                            <div className="flex items-start justify-between">
                                <div>
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200/60">
                                        Sold Units
                                    </span>
                                    <h3 className="text-2xl lg:text-3xl font-black text-slate-900 mt-2 tracking-tight">
                                        {isLoading ? (
                                            <span className="loading loading-spinner loading-sm text-sky-600" />
                                        ) : (
                                            `${Number(todayStats.soldUnits || 0).toLocaleString()} Units`
                                        )}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                        Physical items checked out
                                    </p>
                                </div>
                                <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                                    <Package size={20} />
                                </div>
                            </div>
                            <div className="mt-3 pt-2.5 border-t border-sky-100/70 flex items-center justify-between">
                                {renderTrendBadge(todayStats.percentageChanges?.soldUnits)}
                                <span className="text-[11px] text-slate-400 font-medium">
                                    Yest: {todayStats.yesterdaySoldUnits} units
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* -------------------------------------------------------------
                ROW 2: Sales Trend Velocity Graph (7/14/30D) + Today's Sold Products Feed
            ------------------------------------------------------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start max-h-[463px]">
                {/* 2A: Sales Velocity Chart (lg:col-span-7) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                    {/* Graph Card Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                            <div className="flex items-center gap-2">
                                <TrendingUp size={18} className="text-blue-600" />
                                <h2 className="text-base font-bold text-slate-900">
                                    Sales Velocity &amp; Revenue Trend
                                </h2>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Daily invoiced sales and actual collections over time
                            </p>
                        </div>

                        {/* Changeable Days Timeframe Buttons (7, 14, 30 Days) */}
                        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
                            {[
                                { count: 7, label: "7 Days" },
                                { count: 14, label: "14 Days" },
                                { count: 30, label: "30 Days" }
                            ].map((tab) => {
                                const active = selectedDays === tab.count;
                                return (
                                    <button
                                        key={tab.count}
                                        type="button"
                                        onClick={() => setSelectedDays(tab.count)}
                                        className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${active
                                                ? "bg-white text-blue-600 shadow-xs border border-slate-200"
                                                : "text-slate-600 hover:text-slate-900"
                                            }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Period Summary Quick Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-3 border-b border-slate-100 text-xs">
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                {selectedDays}D Total Revenue
                            </span>
                            <span className="font-extrabold text-slate-900 text-sm sm:text-base">
                                {fmt(salesTrend.summary?.totalRevenue)}
                            </span>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                {selectedDays}D Total Profit
                            </span>
                            <span
                                className={`font-extrabold text-sm sm:text-base ${(Number(salesTrend.summary?.totalProfit) || 0) < 0 ? "text-rose-600" : "text-teal-700"
                                    }`}
                            >
                                {fmt(salesTrend.summary?.totalProfit)}{" "}
                                <span className="text-[10px] font-semibold text-slate-500">
                                    ({salesTrend.summary?.profitMargin ?? 0}%)
                                </span>
                            </span>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Daily Average
                            </span>
                            <span className="font-extrabold text-blue-600 text-sm sm:text-base">
                                {fmt(salesTrend.summary?.dailyAverage)}
                            </span>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Peak Sales Day
                            </span>
                            <span className="font-extrabold text-slate-900 text-sm sm:text-base">
                                {salesTrend.summary?.peakDay?.label || "N/A"}{" "}
                                <span className="text-[11px] font-medium text-emerald-600">
                                    ({fmt(salesTrend.summary?.peakDay?.sales)})
                                </span>
                            </span>
                        </div>
                    </div>

                    {/* Interactive SVG Chart */}
                    <div className="relative pt-4">
                        {/* Hover Tooltip Overlay */}
                        {activePoint && (
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-800">
                                        {activePoint.dayName}, {activePoint.label}
                                    </span>
                                    <span className="badge badge-xs bg-slate-200 text-slate-700">
                                        {activePoint.orders} {activePoint.orders === 1 ? "order" : "orders"}
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                                    <span className="text-blue-600 font-bold">
                                        Sales: {fmt(activePoint.sales)}
                                    </span>
                                    <span
                                        className={`font-bold ${(Number(activePoint.profit) || 0) < 0 ? "text-rose-600" : "text-teal-700"
                                            }`}
                                    >
                                        Profit: {fmt(activePoint.profit)}
                                    </span>
                                    <span className="text-emerald-600 font-bold">
                                        Collected: {fmt(activePoint.collection)}
                                    </span>
                                    {Number(activePoint.refund) > 0 && (
                                        <span className="text-rose-600 font-bold">
                                            Refund: {fmt(activePoint.refund)}
                                        </span>
                                    )}
                                    <span className="text-slate-500 font-medium">
                                        Units: {activePoint.units}
                                    </span>
                                </div>
                            </div>
                        )}

                        <div ref={chartContainerRef} className="w-full overflow-hidden">
                            <svg
                                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                                className="w-full h-56 block select-none"
                            >
                                <defs>
                                    <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2563eb" stopOpacity="0.32" />
                                        <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                                    </linearGradient>
                                </defs>

                                {/* Y-Axis Guide Lines */}
                                {[0, 0.33, 0.66, 1].map((pct, idx) => {
                                    const y = chartHeight - paddingY - pct * (chartHeight - paddingY * 2);
                                    const val = Math.round(maxSalesValue * pct);
                                    return (
                                        <g key={idx}>
                                            <line
                                                x1={paddingLeft}
                                                y1={y}
                                                x2={chartWidth - paddingRight}
                                                y2={y}
                                                stroke="#f1f5f9"
                                                strokeDasharray="4 4"
                                                strokeWidth="1"
                                                className="stroke-slate-100 dark:stroke-slate-800"
                                            />
                                            <text
                                                x={paddingLeft - 6}
                                                y={y + 3}
                                                textAnchor="end"
                                                fontSize="9"
                                                fill="#94a3b8"
                                                fontWeight="500"
                                            >
                                                ৳{val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* Sales Area Fill */}
                                {salesAreaD && (
                                    <path d={salesAreaD} fill="url(#salesGradient)" />
                                )}

                                {/* Collection Line (dashed emerald) */}
                                {collectionPathD && (
                                    <path
                                        d={collectionPathD}
                                        fill="none"
                                        stroke="#10b981"
                                        strokeWidth="2"
                                        strokeDasharray="3 3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                )}

                                {/* Sales Line (solid blue) */}
                                {salesPathD && (
                                    <path
                                        d={salesPathD}
                                        fill="none"
                                        stroke="#2563eb"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                )}

                                {/* Data Points & Hover Targets */}
                                {coordinates.map((pt, idx) => {
                                    const isHovered = hoveredPointIndex === idx;
                                    return (
                                        <g
                                            key={idx}
                                            onMouseEnter={() => setHoveredPointIndex(idx)}
                                            onMouseLeave={() => setHoveredPointIndex(null)}
                                            className="cursor-pointer"
                                        >
                                            {/* Hover vertical dashed guide line */}
                                            {isHovered && (
                                                <line
                                                    x1={pt.x}
                                                    y1={paddingY}
                                                    x2={pt.x}
                                                    y2={chartHeight - paddingY}
                                                    stroke="#3b82f6"
                                                    strokeDasharray="3 3"
                                                    strokeWidth="1.5"
                                                />
                                            )}

                                            {/* Sales Point Dot */}
                                            <circle
                                                cx={pt.x}
                                                cy={pt.ySales}
                                                r={isHovered ? 6 : 4}
                                                fill="#ffffff"
                                                stroke="#2563eb"
                                                strokeWidth={isHovered ? 3 : 2}
                                                className="fill-white dark:fill-slate-900 transition-all duration-150"
                                            />

                                            {/* Collection Point Dot */}
                                            <circle
                                                cx={pt.x}
                                                cy={pt.yCollection}
                                                r={isHovered ? 4.5 : 3}
                                                fill="#ffffff"
                                                stroke="#10b981"
                                                strokeWidth="2"
                                                className="fill-white dark:fill-slate-900 transition-all duration-150"
                                            />

                                            {/* Transparent hit area */}
                                            <rect
                                                x={pt.x - 15}
                                                y={paddingY}
                                                width={30}
                                                height={chartHeight - paddingY * 2}
                                                fill="transparent"
                                            />

                                            {/* X-axis Date Label */}
                                            <text
                                                x={pt.x}
                                                y={chartHeight - 6}
                                                textAnchor="middle"
                                                fontSize={coordinates.length > 14 ? "8" : "9"}
                                                fill={isHovered ? "#1e293b" : "#64748b"}
                                                fontWeight={isHovered ? "bold" : "normal"}
                                            >
                                                {coordinates.length > 14 && idx % 2 !== 0 ? "" : pt.label}
                                            </text>
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>

                        {/* Chart Legend */}
                        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                            <div className="flex items-center gap-4">
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-0.5 bg-blue-600 rounded-full" />
                                    <span className="font-semibold text-slate-700">Gross Sales</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-0.5 border-b border-dashed border-emerald-500" />
                                    <span className="font-semibold text-slate-700">Collections</span>
                                </div>
                            </div>
                            <span className="text-[11px] text-slate-400">
                                Hover points for exact details
                            </span>
                        </div>
                    </div>
                </div>

                {/* 2B: Today's Sold Products Feed (lg:col-span-5) */}
                <div className="lg:col-span-5 h-full max-h-[463px] bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                    <div className="h-full">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <div className="flex items-center gap-2">
                                    <ShoppingBag size={18} className="text-blue-600" />
                                    <h2 className="text-base font-bold text-slate-900">
                                        Today&apos;s Sold Products
                                    </h2>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Current day live item checkout feed
                                </p>
                            </div>
                            <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold">
                                {todaySoldProducts.items?.length || 0} Products
                            </span>
                        </div>

                        {/* Basket Summary Mini Bar */}
                        <div className="flex items-center justify-between bg-slate-50 rounded-xl p-2.5 my-3 text-xs border border-slate-200/80">
                            <span className="text-slate-600 font-medium">
                                Day Basket: <strong className="text-slate-900">{todaySoldProducts.summary?.totalUnitsSold || 0} Units</strong>
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="text-slate-600 font-medium">
                                Diversity: <strong className="text-slate-900">{todaySoldProducts.summary?.uniqueProductLines || 0} Lines</strong>
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="font-extrabold text-blue-700">
                                {fmt(todaySoldProducts.summary?.totalRevenue)}
                            </span>
                        </div>

                        {/* Scrollable Item Stream */}
                        <div className="space-y-2.5 min-h-0 max-h-[260px] overflow-y-auto pr-1">
                            {!todaySoldProducts.items || todaySoldProducts.items.length === 0 ? (
                                <div className="text-center py-10 px-4">
                                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-2">
                                        <ShoppingBag size={22} />
                                    </div>
                                    <p className="text-sm font-semibold text-slate-700">No sales recorded yet today</p>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Items will stream here live as soon as orders are completed in POS.
                                    </p>
                                    <Link
                                        href="/pos"
                                        className="btn btn-xs bg-blue-600 text-white hover:bg-blue-700 rounded-lg mt-3"
                                    >
                                        <Plus size={12} /> Create First Sale
                                    </Link>
                                </div>
                            ) : (
                                todaySoldProducts.items.map((item, idx) => {
                                    const imgUrl = resolveImageUrl(item.image);
                                    const rawPriceType = String(item.priceType || "").toLowerCase();
                                    const isRetail = rawPriceType === "retailprice" || rawPriceType === "retail";
                                    const isMrp = rawPriceType === "mrp";
                                    return (
                                        <div
                                            key={idx}
                                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-slate-50/70 transition-colors"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                                                    {imgUrl ? (
                                                        <Image
                                                            src={imgUrl}
                                                            alt={item.name || "Product"}
                                                            width={40}
                                                            height={40}
                                                            unoptimized
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <Package size={18} className="text-slate-400" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    {item.productId ? (
                                                        <Link
                                                            href={`/product/${item.productId}`}
                                                            className="text-xs font-bold text-slate-900 truncate hover:text-blue-600 hover:underline block"
                                                        >
                                                            {item.name}
                                                        </Link>
                                                    ) : (
                                                        <p className="text-xs font-bold text-slate-900 truncate">
                                                            {item.name}
                                                        </p>
                                                    )}
                                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                                                        <span>{item.quantity} × {fmt(item.unitPrice)}</span>
                                                        {(isRetail || isMrp) && (
                                                            <>
                                                                <span>•</span>
                                                                <span
                                                                    className={`inline-flex items-center px-1.5 py-px rounded text-[9px] font-bold uppercase tracking-wide border ${
                                                                        isRetail
                                                                            ? "bg-blue-50 text-blue-700 border-blue-200"
                                                                            : "bg-amber-50 text-amber-800 border-amber-200"
                                                                    }`}
                                                                >
                                                                    {isRetail ? "Retail" : "MRP"}
                                                                </span>
                                                            </>
                                                        )}
                                                        <span>•</span>
                                                        <span className="text-slate-400">{item.time || "Today"}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="text-right shrink-0">
                                                <p className="text-xs font-extrabold text-slate-900">
                                                    {fmt(item.total)}
                                                </p>
                                                {item.saleId ? (
                                                    <Link
                                                        href={`/sales-report/${item.saleId}`}
                                                        className="text-[10px] text-blue-600 hover:underline flex items-center justify-end gap-0.5 font-medium"
                                                    >
                                                        <span>{item.invoiceNo ? `#${item.invoiceNo.split("-")[1] || item.invoiceNo}` : "Invoice"}</span>
                                                        <ExternalLink size={9} />
                                                    </Link>
                                                ) : (
                                                    <span className="text-[10px] text-slate-400">
                                                        {item.paymentMethod || "Cash"}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100  text-right">
                        <Link
                            href="/sales-report"
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                        >
                            <span>View All Sales Reports</span>
                            <ArrowRight size={13} />
                        </Link>
                    </div>
                </div>
            </div>

            {/* -------------------------------------------------------------
                ROW 3: Overall Operations Triple Grid
                1. Top Selling Products
                2. Recent Complete Invoices
                3. Action Required (Low Stock Warning)
            ------------------------------------------------------------- */}
            <div>
                <div className="flex items-center justify-between mb-3 px-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Layers size={14} className="text-blue-600" />
                        <span>Overall Store Operations &amp; Inventory Alerts</span>
                    </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* 3A: Top Selling Products */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <TrendingUp size={18} className="text-blue-600" />
                                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                                            Top Selling Products
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Highest revenue generating items
                                    </p>
                                </div>
                                <span className="badge badge-sm bg-slate-100 text-slate-700 font-semibold">
                                    All-Time
                                </span>
                            </div>

                            <div className="space-y-3 mt-3">
                                {topSellingProducts.length === 0 ? (
                                    <div className="text-center py-10 text-xs text-slate-400">
                                        No sales data available yet
                                    </div>
                                ) : (
                                    topSellingProducts.slice(0, 5).map((prod, idx) => {
                                        const imgUrl = resolveImageUrl(prod.image);
                                        const rank = idx + 1;
                                        return (
                                            <div
                                                key={prod.productId || idx}
                                                className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-slate-50/70 transition-colors"
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span
                                                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${rank === 1
                                                                    ? "bg-amber-400 text-amber-950 shadow-xs"
                                                                    : rank === 2
                                                                        ? "bg-slate-300 text-slate-800"
                                                                        : rank === 3
                                                                            ? "bg-amber-700/20 text-amber-900"
                                                                            : "bg-slate-100 text-slate-600"
                                                                }`}
                                                        >
                                                            {rank}
                                                        </span>
                                                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                                                            {imgUrl ? (
                                                                <Image
                                                                    src={imgUrl}
                                                                    alt={prod.name || "Product"}
                                                                    width={32}
                                                                    height={32}
                                                                    unoptimized
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            ) : (
                                                                <Package size={15} className="text-slate-400" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            {prod.productId ? (
                                                                <Link
                                                                    href={`/product/${prod.productId}`}
                                                                    className="text-xs font-bold text-slate-900 truncate hover:text-blue-600 block"
                                                                >
                                                                    {prod.name}
                                                                </Link>
                                                            ) : (
                                                                <p className="text-xs font-bold text-slate-900 truncate">
                                                                    {prod.name}
                                                                </p>
                                                            )}
                                                            <p className="text-[11px] text-slate-500">
                                                                {prod.unitsSold} units sold
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="text-right shrink-0">
                                                        <p className="text-xs font-extrabold text-slate-900">
                                                            {fmt(prod.totalRevenue)}
                                                        </p>
                                                        <span className="text-[10px] font-semibold text-blue-600">
                                                            {prod.revenueShare}% share
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Mini Revenue Share Progress Bar */}
                                                <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                                                    <div
                                                        className="bg-blue-600 h-1.5 rounded-full"
                                                        style={{ width: `${Math.min(100, Math.max(5, prod.revenueShare || 5))}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 mt-3 text-right">
                            <Link
                                href="/product"
                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                            >
                                <span>View Full Product Catalog</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </div>

                    {/* 3B: Recent Complete Invoices */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <FileText size={18} className="text-blue-600" />
                                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                                            Recent Invoices
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Latest completed customer sales
                                    </p>
                                </div>
                                <span className="badge badge-sm bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold">
                                    Completed
                                </span>
                            </div>

                            <div className="space-y-2.5 mt-3">
                                {recentInvoices.length === 0 ? (
                                    <div className="text-center py-10 text-xs text-slate-400">
                                        No recent invoices found
                                    </div>
                                ) : (
                                    recentInvoices.slice(0, 5).map((inv) => {
                                        const isPaid = (inv.paymentStatus || "").toLowerCase() === "paid";
                                        return (
                                            <div
                                                key={inv._id}
                                                className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-slate-50/70 transition-colors"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <Link
                                                            href={`/sales-report/${inv._id}`}
                                                            className="text-xs font-bold text-blue-600 hover:underline truncate"
                                                        >
                                                            #{inv.invoiceNo}
                                                        </Link>
                                                        <span
                                                            className={`badge badge-xs font-semibold ${isPaid
                                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                    : "bg-rose-50 text-rose-700 border-rose-200"
                                                                }`}
                                                        >
                                                            {isPaid ? "Paid" : `Due: ${fmt(inv.dueAmount)}`}
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                                        {inv.customerName || "Walk-In Customer"}
                                                        {inv.itemSummary ? ` • ${inv.itemSummary}` : ""}
                                                    </p>
                                                </div>

                                                <div className="text-right shrink-0">
                                                    <p className="text-xs font-extrabold text-slate-900">
                                                        {fmt(inv.totalPayable)}
                                                    </p>
                                                    <p className="text-[10px] text-slate-400">
                                                        {inv.date ? format(new Date(inv.date), "dd MMM, hh:mm a") : "—"}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 mt-3 text-right">
                            <Link
                                href="/sales-report"
                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                            >
                                <span>Browse All Transactions</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </div>

                    {/* 3C: Action Required (Low Stock & Out-of-Stock Warnings) */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <ShieldAlert size={18} className="text-rose-600" />
                                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                                            Action Required
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Low stock &amp; replenish warnings
                                    </p>
                                </div>
                                <span className="badge badge-sm bg-rose-50 text-rose-700 border-rose-200 font-bold">
                                    {actionRequired.length} Alerts
                                </span>
                            </div>

                            <div className="space-y-2.5 mt-3">
                                {actionRequired.length === 0 ? (
                                    <div className="text-center py-10 px-4">
                                        <CheckCircle2 size={24} className="text-emerald-500 mx-auto mb-2" />
                                        <p className="text-sm font-semibold text-slate-700">All Stock Healthy</p>
                                        <p className="text-xs text-slate-400 mt-0.5">
                                            No products are currently under minimum safety thresholds.
                                        </p>
                                    </div>
                                ) : (
                                    actionRequired.slice(0, 5).map((item, idx) => {
                                        const isOutOfStock = item.status === "OUT_OF_STOCK" || (Number(item.stock) || 0) <= 0;
                                        const imgUrl = resolveImageUrl(item.image);
                                        return (
                                            <div
                                                key={item.productId || idx}
                                                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors ${isOutOfStock
                                                        ? "bg-rose-50/40 border-rose-200 hover:bg-rose-50"
                                                        : "bg-amber-50/40 border-amber-200 hover:bg-amber-50"
                                                    }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                                                        {imgUrl ? (
                                                            <Image
                                                                src={imgUrl}
                                                                alt={item.name || "Product"}
                                                                width={36}
                                                                height={36}
                                                                unoptimized
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            <AlertCircle
                                                                size={16}
                                                                className={isOutOfStock ? "text-rose-500" : "text-amber-500"}
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-slate-900 truncate">
                                                            {item.name}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 truncate">
                                                            Vendor: {item.supplierName || "Default Supplier"}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="text-right shrink-0">
                                                    <span
                                                        className={`badge badge-sm font-bold ${isOutOfStock
                                                                ? "bg-rose-600 text-white border-rose-600"
                                                                : "bg-amber-100 text-amber-800 border-amber-300"
                                                            }`}
                                                    >
                                                        {isOutOfStock ? "0 Units Left" : `${item.stock} Units Left`}
                                                    </span>
                                                    <Link
                                                        href="/new-purchase"
                                                        className="text-[10px] text-blue-600 hover:underline block font-semibold mt-1"
                                                    >
                                                        + Restock
                                                    </Link>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 mt-3 text-right">
                            <Link
                                href="/new-purchase"
                                className="text-xs font-semibold text-rose-600 hover:text-rose-800 inline-flex items-center gap-1"
                            >
                                <span>Create Purchase Order (Restock)</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* -------------------------------------------------------------
                ROW 4: Store Summary Snapshot Bar
            ------------------------------------------------------------- */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                <div className="flex items-center justify-between mb-3 px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Total Catalog &amp; Operational Snapshot
                    </span>
                    <span className="text-xs text-slate-400">
                        Lifetime Store Invoices: {Number(storeSummary.lifetimeOrders || 0).toLocaleString()}
                    </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-center">
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Catalog Products</span>
                        <span className="text-base font-black text-slate-800 mt-0.5 block">
                            {Number(storeSummary.catalogProducts || 0).toLocaleString()}
                        </span>
                    </div>

                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Warehouse Stock</span>
                        <span className="text-base font-black text-emerald-600 mt-0.5 block">
                            {Number(storeSummary.warehouseUnits || 0).toLocaleString()} Units
                        </span>
                    </div>

                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Categories</span>
                        <span className="text-base font-black text-slate-800 mt-0.5 block">
                            {Number(storeSummary.totalCategories || 0).toLocaleString()}
                        </span>
                    </div>

                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Suppliers</span>
                        <span className="text-base font-black text-slate-800 mt-0.5 block">
                            {Number(storeSummary.totalSuppliers || 0).toLocaleString()}
                        </span>
                    </div>

                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Lifetime Revenue</span>
                        <span className="text-base font-black text-blue-700 mt-0.5 block">
                            {fmt(storeSummary.lifetimeRevenue)}
                        </span>
                    </div>

                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Lifetime Collection</span>
                        <span className="text-base font-black text-emerald-700 mt-0.5 block">
                            {fmt(storeSummary.lifetimeCollection)}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
