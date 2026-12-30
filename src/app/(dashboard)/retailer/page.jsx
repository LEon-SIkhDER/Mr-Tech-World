"use client";
import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { format } from "date-fns";
import toast from "react-hot-toast";
import {
    AlertCircle,
    CheckCircle2,
    Edit,
    Eye,
    Phone,
    Plus,
    Search,
    Store,
    Trash2,
    TrendingUp,
    Wallet,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import showSwal from "@/utils/showSwal";
import ActionDropdown from "@/Components/ActionDropdown";
import CollectRetailerDueModal from "@/Components/Modals/CollectRetailerDueModal";
import RetailerFormModal from "./RetailerFormModal";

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
        if (Number.isNaN(dt.getTime())) return "—";
        return format(dt, "dd MMM yyyy");
    } catch {
        return "—";
    }
};

const RetailersPage = () => {
    const queryClient = useQueryClient();
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [dueFilter, setDueFilter] = useState("all"); // 'all' | 'due' | 'settled'
    const [sortBy, setSortBy] = useState("dueDesc"); // 'dueDesc' | 'salesDesc' | 'recent' | 'nameAsc'
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingRetailer, setEditingRetailer] = useState(null);
    const [collectDueRetailer, setCollectDueRetailer] = useState(null);
    const debounceTimer = useRef(null);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(val);
        }, 300);
    };

    const clearFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setDueFilter("all");
    };

    useEffect(() => {
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, []);

    const { data, isLoading, refetch } = useQuery({
        queryKey: ["retailers", debouncedSearch, dueFilter, sortBy],
        queryFn: async () => {
            const params = new URLSearchParams();
            if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
            if (dueFilter !== "all") params.set("dueFilter", dueFilter);
            if (sortBy) params.set("sortBy", sortBy);
            const qs = params.toString();
            const { data: res } = await axiosInstance.get(qs ? `/retailers?${qs}` : "/retailers");
            return res;
        },
    });

    const retailers = Array.isArray(data?.retailers) ? data.retailers : [];
    const summary = data?.summary || {
        totalRetailers: 0,
        activeRetailers: 0,
        retailersWithDue: 0,
        totalOrders: 0,
        grossSales: 0,
        totalReturnCredit: 0,
        netSales: 0,
        netCollected: 0,
        totalDue: 0,
    };

    const invalidateAllRetailerData = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["retailers"] }),
            queryClient.invalidateQueries({ queryKey: ["retailers-names"] }),
            queryClient.invalidateQueries({ queryKey: ["retailer-details"] }),
            queryClient.invalidateQueries({ queryKey: ["retailer-details-for-collect-due"] }),
            queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
        ]);
        await refetch();
    };

    const handleDelete = (retailer) => {
        const linkedOrders = Number(retailer.totalOrders) || 0;
        if (linkedOrders > 0) {
            showSwal({
                title: "Cannot Delete Retailer",
                html: `<div class="text-left text-sm space-y-2">
                    <p><strong>"${retailer.name}"</strong> cannot be deleted because <strong>${linkedOrders}</strong> retail invoice(s) are linked to this account.</p>
                    <p class="text-xs text-rose-600 font-semibold">To keep your sales and due ledger accurate, retailers with existing invoices cannot be removed.</p>
                </div>`,
                icon: "warning",
                confirmButtonText: "Understood",
                confirmButtonColor: "#2563eb",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        showSwal({
            title: "Delete Retailer?",
            text: `Are you sure you want to remove "${retailer.name}"? This action cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        }).then(async (result) => {
            if (!result.isConfirmed) return;
            const toastId = toast.loading("Deleting retailer...");
            try {
                const { data: res } = await axiosInstance.delete(`/retailer/${retailer._id}`);
                if (!res?.acknowledged && !res?.deletedCount) {
                    throw new Error(res?.message || "Failed to delete retailer");
                }
                toast.success("Retailer deleted successfully", { id: toastId });
                await invalidateAllRetailerData();
            } catch (err) {
                toast.error(
                    err?.response?.data?.message || err?.message || "Failed to delete retailer",
                    { id: toastId }
                );
            }
        });
    };

    const hasActiveFilter = Boolean(debouncedSearch.trim() || dueFilter !== "all");

    return (
        <div className="space-y-6 p-4">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">
                        Retailers
                    </h1>
                    <h2 className="text-sm font-normal text-base-content/60 mt-1">
                        Track wholesale retail buyers, outstanding dues, and dedicated account ledgers
                    </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setIsAddOpen(true)}
                        className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-4 bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150"
                    >
                        <Plus size={16} className="stroke-[2.5]" />
                        <span>Add Retailer</span>
                    </button>
                </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Total Retailers
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                            {summary.totalRetailers}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {summary.activeRetailers} with retail orders
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/70 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        <Store size={19} />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Net Retail Sales
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                            {fmt(summary.netSales)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {summary.totalOrders} retail invoice{summary.totalOrders === 1 ? "" : "s"}
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                        <TrendingUp size={19} />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Net Collected
                        </p>
                        <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                            {fmt(summary.netCollected)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Total cash received
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-800/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Wallet size={19} />
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Total Outstanding Due
                        </p>
                        <p
                            className={`text-xl font-extrabold mt-0.5 tabular-nums ${
                                summary.totalDue > 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                            }`}
                        >
                            {fmt(summary.totalDue)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {summary.retailersWithDue} retailer{summary.retailersWithDue === 1 ? "" : "s"} with due
                        </p>
                    </div>
                    <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                            summary.totalDue > 0
                                ? "bg-rose-50 dark:bg-rose-950/60 border-rose-100 dark:border-rose-800/70 text-rose-600 dark:text-rose-400"
                                : "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-100 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400"
                        }`}
                    >
                        {summary.totalDue > 0 ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
                    </div>
                </div>
            </div>

            {/* Retailers Table Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                {/* Toolbar */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                        <div className="relative w-full sm:w-80">
                            <input
                                type="text"
                                value={searchInput}
                                onChange={handleSearchChange}
                                placeholder="Search retailers by name, phone, address..."
                                className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none transition-all"
                            />
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchInput("");
                                        setDebouncedSearch("");
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {/* Due Filter Pills */}
                        <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
                            {[
                                { id: "all", label: "All" },
                                { id: "due", label: "With Due" },
                                { id: "settled", label: "Settled" },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setDueFilter(opt.id)}
                                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                                        dueFilter === opt.id
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-2.5">
                        <select
                            aria-label="Sort retailers"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            className="select select-xs h-9 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                        >
                            <option value="dueDesc">Sort: Highest Due</option>
                            <option value="salesDesc">Sort: Highest Sales</option>
                            <option value="recent">Sort: Recent Activity</option>
                            <option value="nameAsc">Sort: Name (A–Z)</option>
                        </select>

                        <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                            Showing <strong className="text-slate-800 dark:text-slate-200">{retailers.length}</strong>
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider">
                                <th className="w-12 text-center">S/N</th>
                                <th>Retailer Name</th>
                                <th>Phone</th>
                                <th className="text-center">Invoices</th>
                                <th className="text-right">Net Sales</th>
                                <th className="text-right">Collected</th>
                                <th className="text-right">Due Balance</th>
                                <th>Last Sale</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={9} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <span className="loading loading-spinner loading-md text-blue-600" />
                                            <span>Loading retailers...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : retailers.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                                                <Store size={24} />
                                            </div>
                                            <div>
                                                <p className="font-medium text-slate-700 dark:text-slate-200">
                                                    No retailers found
                                                </p>
                                                <p className="text-xs text-slate-400 mt-0.5 max-w-sm">
                                                    {hasActiveFilter
                                                        ? "No retailers matched your current search or filter."
                                                        : "Retailers are automatically saved when completing a Retail sale in POS, or you can add one manually."}
                                                </p>
                                                {hasActiveFilter ? (
                                                    <button
                                                        type="button"
                                                        onClick={clearFilters}
                                                        className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 mt-2.5 cursor-pointer"
                                                    >
                                                        Clear filters
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsAddOpen(true)}
                                                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl px-3.5 gap-1.5 mt-3 cursor-pointer inline-flex items-center text-xs font-semibold"
                                                    >
                                                        <Plus size={15} />
                                                        <span>Add Retailer</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                retailers.map((retailer, index) => {
                                    const totalDue = Number(retailer.totalDue) || 0;
                                    const totalOrders = Number(retailer.totalOrders) || 0;
                                    const totalUnits = Number(retailer.totalUnits) || 0;

                                    return (
                                        <tr
                                            key={retailer._id || index}
                                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 transition-colors"
                                        >
                                            <th className="w-12 text-center font-normal text-slate-500">
                                                {index + 1}
                                            </th>
                                            <td className="min-w-[210px]">
                                                <Link
                                                    href={`/retailer/${retailer._id}`}
                                                    className="flex items-center gap-3 group cursor-pointer"
                                                >
                                                    <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/70 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 font-bold text-xs transition-colors">
                                                        {retailer.name?.slice(0, 2).toUpperCase() || "RT"}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 leading-tight flex flex-wrap items-center gap-1.5 transition-colors">
                                                            <span className="truncate">{retailer.name}</span>
                                                            {retailer.retailerCode && (
                                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                                    {retailer.retailerCode}
                                                                </span>
                                                            )}
                                                            {totalDue > 0 && (
                                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 font-mono tabular-nums">
                                                                    {retailer.dueOrdersCount || 1} Due
                                                                </span>
                                                            )}
                                                        </div>
                                                        {retailer.address && (
                                                            <div className="text-[11px] text-slate-400 truncate max-w-[220px] mt-0.5">
                                                                {retailer.address}
                                                            </div>
                                                        )}
                                                    </div>
                                                </Link>
                                            </td>

                                            <td>
                                                {retailer.phone ? (
                                                    <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-700 dark:text-slate-300">
                                                        <Phone size={12} className="text-slate-400 shrink-0" />
                                                        {retailer.phone}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>

                                            <td className="text-center">
                                                <div className="inline-flex flex-col items-center">
                                                    <span className="badge badge-sm bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 font-semibold tabular-nums">
                                                        {totalOrders} {totalOrders === 1 ? "Order" : "Orders"}
                                                    </span>
                                                    {totalUnits > 0 && (
                                                        <span className="text-[10px] text-slate-400 mt-0.5">
                                                            {totalUnits} unit{totalUnits === 1 ? "" : "s"}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="text-right font-mono font-semibold text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                                                {fmt(retailer.netSales)}
                                            </td>

                                            <td className="text-right font-mono font-semibold text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                {fmt(retailer.netCollected)}
                                            </td>

                                            <td className="text-right font-mono tabular-nums">
                                                {totalDue > 0 ? (
                                                    <span className="font-extrabold text-xs text-rose-600 dark:text-rose-400">
                                                        {fmt(totalDue)}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                        <CheckCircle2 size={12} />
                                                        Settled
                                                    </span>
                                                )}
                                            </td>

                                            <td className="text-xs text-slate-500 whitespace-nowrap">
                                                {formatDateSafe(retailer.lastSaleDate)}
                                            </td>

                                            <td className="text-right">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    {totalDue > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setCollectDueRetailer(retailer)}
                                                            className="btn btn-xs h-7 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-semibold gap-1 cursor-pointer whitespace-nowrap"
                                                        >
                                                            <Wallet size={12} />
                                                            <span>Collect Due</span>
                                                        </button>
                                                    )}
                                                    <ActionDropdown>
                                                        <li>
                                                            <Link
                                                                href={`/retailer/${retailer._id}`}
                                                                className="flex items-center gap-2 text-slate-700 dark:text-slate-200"
                                                            >
                                                                <Eye size={14} className="text-blue-600" />
                                                                <span>View Ledger</span>
                                                            </Link>
                                                        </li>
                                                        {totalDue > 0 && (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setCollectDueRetailer(retailer)}
                                                                    className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400"
                                                                >
                                                                    <Wallet size={14} />
                                                                    <span>Collect Due</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingRetailer(retailer)}
                                                                className="flex items-center gap-2 text-slate-700 dark:text-slate-200"
                                                            >
                                                                <Edit size={14} className="text-amber-600" />
                                                                <span>Edit Details</span>
                                                            </button>
                                                        </li>
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(retailer)}
                                                                className="flex items-center gap-2 text-rose-600"
                                                            >
                                                                <Trash2 size={14} />
                                                                <span>Delete</span>
                                                            </button>
                                                        </li>
                                                    </ActionDropdown>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {isAddOpen && (
                <RetailerFormModal
                    key="add-retailer"
                    isOpen={isAddOpen}
                    onClose={() => setIsAddOpen(false)}
                    onSaved={invalidateAllRetailerData}
                />
            )}

            {editingRetailer && (
                <RetailerFormModal
                    key={`edit-${editingRetailer._id}`}
                    retailer={editingRetailer}
                    isOpen={Boolean(editingRetailer)}
                    onClose={() => setEditingRetailer(null)}
                    onSaved={invalidateAllRetailerData}
                />
            )}

            {collectDueRetailer && (
                <CollectRetailerDueModal
                    key={`collect-${collectDueRetailer._id}`}
                    isOpen={Boolean(collectDueRetailer)}
                    retailer={collectDueRetailer}
                    onClose={() => setCollectDueRetailer(null)}
                    onCollected={invalidateAllRetailerData}
                />
            )}
        </div>
    );
};

export default RetailersPage;
