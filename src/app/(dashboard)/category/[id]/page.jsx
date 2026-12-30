"use client";
import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import toast from "react-hot-toast";
import {
    AlertCircle,
    AlertTriangle,
    ArrowLeft,
    Boxes,
    CheckCircle2,
    Edit,
    ExternalLink,
    FolderTree,
    Layers,
    Package,
    Plus,
    RefreshCw,
    ShoppingCart,
    Tag,
    Trash2,
    TrendingUp,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import showSwal from "@/utils/showSwal";
import EditCategory from "../EditCategory";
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

export default function CategoryDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [isEditOpen, setIsEditOpen] = useState(false);

    const { data, isLoading, isError, isFetching, refetch } = useQuery({
        queryKey: ["category-details", id],
        queryFn: async () => {
            const { data: res } = await axiosInstance.get(`/category/${id}/details`);
            return res;
        },
        enabled: Boolean(id),
    });

    const category = data?.category || null;
    const stats = data?.stats || {
        totalProducts: 0,
        activeProducts: 0,
        inactiveProducts: 0,
        totalVariants: 0,
        totalStock: 0,
        inStockProducts: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0,
        inventoryCostValue: 0,
        projectedRetailValue: 0,
        projectedMrpValue: 0,
        projectedGrossProfit: 0,
        grossProfitMargin: 0,
    };
    const brandsBreakdown = Array.isArray(data?.brandsBreakdown) ? data.brandsBreakdown : [];
    const stockAlerts = Array.isArray(data?.stockAlerts) ? data.stockAlerts : [];

    const handleCategoryUpdated = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["category-details", id] }),
            queryClient.invalidateQueries({ queryKey: ["categories"] }),
            queryClient.invalidateQueries({ queryKey: ["categoriesName"] }),
        ]);
        await refetch();
    };

    const handleDelete = () => {
        if (!category) return;
        const linkedProducts = Number(stats.totalProducts) || 0;

        if (linkedProducts > 0) {
            showSwal({
                title: "Cannot Delete Category",
                html: `<div class="text-left text-sm space-y-2">
                    <p><strong>"${category.name}"</strong> cannot be deleted because products in your catalog belong to this category:</p>
                    <ul class="list-disc pl-5 text-xs text-slate-600 space-y-1">
                        <li><strong>${linkedProducts}</strong> catalog product(s) currently assigned</li>
                    </ul>
                    <p class="text-xs text-rose-600 font-semibold pt-1">To protect your catalog integrity, categories with active products cannot be removed. Please reassign or delete the products first.</p>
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
            title: "Delete Category?",
            text: `Are you sure you want to remove "${category.name}"? This action cannot be undone.`,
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
            const toastId = toast.loading("Deleting category...");
            try {
                const { data: res } = await axiosInstance.delete(`/category/${category._id}`);
                if (!res?.acknowledged && !res?.deletedCount) {
                    throw new Error("Failed to delete category");
                }
                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: ["categories"] }),
                    queryClient.invalidateQueries({ queryKey: ["categoriesName"] }),
                ]);
                toast.success("Category deleted successfully", { id: toastId });
                router.push("/category");
            } catch (error) {
                toast.error(
                    error?.response?.data?.message || error?.message || "Failed to delete category",
                    { id: toastId }
                );
            }
        });
    };

    if (isLoading) {
        return (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 animate-pulse">
                <div className="h-9 bg-slate-200 rounded-xl w-64" />
                <div className="h-32 bg-white border border-slate-200 rounded-2xl" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                        <div key={n} className="h-24 bg-white border border-slate-200 rounded-2xl" />
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="h-64 bg-white border border-slate-200 rounded-2xl" />
                    <div className="h-64 bg-white border border-slate-200 rounded-2xl" />
                </div>
            </div>
        );
    }

    if (isError || !category) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4 my-14">
                <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
                    <AlertCircle size={32} />
                </div>
                <h1 className="text-xl font-bold text-slate-900">Category Not Found</h1>
                <p className="text-sm text-slate-500">
                    Could not find category record for ID:{" "}
                    <span className="font-mono font-semibold">{id}</span>.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/category")}
                        className="btn btn-sm bg-white border-slate-300 text-slate-700 gap-1.5"
                    >
                        <ArrowLeft size={15} /> Back to Categories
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

    const totalAlerts = (Number(stats.outOfStockProducts) || 0) + (Number(stats.lowStockProducts) || 0);
    const totalProdCount = Math.max(1, Number(stats.totalProducts) || 0);
    const inStockPct = stats.totalProducts > 0 ? Math.round((stats.inStockProducts / totalProdCount) * 100) : 0;
    const lowStockPct = stats.totalProducts > 0 ? Math.round((stats.lowStockProducts / totalProdCount) * 100) : 0;
    const outStockPct = stats.totalProducts > 0 ? Math.max(0, 100 - inStockPct - lowStockPct) : 0;
    const maxBrandStock = brandsBreakdown.reduce((max, b) => Math.max(max, Number(b.totalStock) || 0), 1);

    return (
        <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-6">
            {/* Top Breadcrumb & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <nav className="flex items-center gap-2 text-xs text-slate-500">
                    <Link
                        href="/category"
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-blue-600"
                    >
                        <ArrowLeft size={14} /> Categories
                    </Link>
                    <span>/</span>
                    <span className="font-bold text-slate-800">{category.name}</span>
                </nav>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="btn btn-sm bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} /> Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsEditOpen(true)}
                        className="btn btn-sm bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <Edit size={14} /> Edit Category
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className={`btn btn-sm rounded-xl gap-1.5 cursor-pointer ${
                            stats.totalProducts > 0
                                ? "bg-white border border-slate-200 text-slate-400 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200"
                                : "bg-white border border-rose-200 text-rose-600 hover:bg-rose-50"
                        }`}
                    >
                        <Trash2 size={14} /> Delete
                    </button>
                    <Link
                        href="/add-product"
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl gap-1.5 font-semibold"
                    >
                        <Plus size={15} /> Add Product
                    </Link>
                </div>
            </div>

            {/* Category Profile Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                    <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-200">
                            <FolderTree size={26} />
                        </div>
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                                    {category.name}
                                </h1>
                                {stats.totalProducts > 0 ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                        <Layers size={12} />
                                        {stats.totalProducts} {stats.totalProducts === 1 ? "Product" : "Products"}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                        Empty Category
                                    </span>
                                )}
                                {totalAlerts > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                        <AlertTriangle size={12} />
                                        {totalAlerts} Stock {totalAlerts === 1 ? "Alert" : "Alerts"}
                                    </span>
                                )}
                            </div>

                            {category.description ? (
                                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
                                    {category.description}
                                </p>
                            ) : (
                                <p className="text-xs text-slate-400 italic">
                                    No description added for this category.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="text-xs text-slate-500 lg:text-right space-y-1 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                        <div>
                            Created:{" "}
                            <strong className="text-slate-800">
                                {formatDateSafe(category.createdAt)}
                            </strong>
                        </div>
                        <div>
                            Last Updated:{" "}
                            <strong className="text-slate-800">
                                {formatDateSafe(category.updatedAt || category.createdAt)}
                            </strong>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                            ID: {category._id}
                        </div>
                    </div>
                </div>
            </section>

            {/* 5 KPI Stat Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                    <InfoTooltip text="Total non-deleted products assigned to this category and total variants across them.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block w-fit">
                            Total Products
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                        {stats.totalProducts}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {stats.activeProducts} active • {stats.totalVariants} variants
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-2xs">
                    <InfoTooltip text="Total sellable units currently in store across all products in this category.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block w-fit">
                            Live Stock
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
                        {stats.totalStock} Units
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {stats.inStockProducts} healthy stock items
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                    <InfoTooltip text="Total purchase cost of remaining inventory batches currently in stock for this category.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block w-fit">
                            Inventory Cost
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                        {fmt(stats.inventoryCostValue)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Stock investment</p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-2xs">
                    <InfoTooltip text="Calculated using Retail Price (RP): total potential sales revenue and gross margin across current stock.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block w-fit">
                            Projected Retail Value
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                        {fmt(stats.projectedRetailValue)}
                    </p>
                    <p className="text-[11px] text-emerald-600 font-semibold mt-0.5 tabular-nums">
                        +{fmt(stats.projectedGrossProfit)} ({stats.grossProfitMargin}%)
                    </p>
                </div>

                <div
                    className={`rounded-2xl p-4 border shadow-2xs ${
                        totalAlerts > 0
                            ? "bg-amber-50/70 border-amber-300"
                            : "bg-white border-slate-200"
                    }`}
                >
                    <InfoTooltip text="Products in this category that are out of stock or at/below their minimum stock alert threshold.">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block w-fit">
                            Low / Out of Stock
                        </span>
                    </InfoTooltip>
                    <p className="text-xl font-black text-amber-800 mt-1 tabular-nums">
                        {totalAlerts}
                    </p>
                    <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        {stats.outOfStockProducts} out • {stats.lowStockProducts} low
                    </p>
                </div>
            </section>

            {/* 2-Column Insights Grid (No Duplicate Products Table) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Valuation & Stock Health */}
                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5 flex flex-col justify-between">
                    <div className="space-y-5">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                                <TrendingUp size={17} className="text-blue-600" />
                                Valuation &amp; Stock Health
                            </h2>
                            <Link
                                href="/product"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                            >
                                <span>Browse Products</span>
                                <ExternalLink size={12} />
                            </Link>
                        </div>

                        {/* Stock Distribution Bar */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs text-slate-600">
                                <span className="font-semibold">Catalog Stock Readiness</span>
                                <span className="font-mono text-[11px] text-slate-500">
                                    {stats.totalProducts} total
                                </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                                {stats.totalProducts > 0 && (
                                    <>
                                        {inStockPct > 0 && (
                                            <div
                                                className="bg-emerald-500 h-full"
                                                style={{ width: `${inStockPct}%` }}
                                            />
                                        )}
                                        {lowStockPct > 0 && (
                                            <div
                                                className="bg-amber-400 h-full"
                                                style={{ width: `${lowStockPct}%` }}
                                            />
                                        )}
                                        {outStockPct > 0 && (
                                            <div
                                                className="bg-rose-500 h-full"
                                                style={{ width: `${outStockPct}%` }}
                                            />
                                        )}
                                    </>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    In Stock: <strong>{stats.inStockProducts}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                                    Low Stock: <strong>{stats.lowStockProducts}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                                    Out of Stock: <strong>{stats.outOfStockProducts}</strong>
                                </span>
                            </div>
                        </div>

                        {/* Financial Valuation Breakdown */}
                        <dl className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                            <div className="px-4 py-2.5 flex items-center justify-between bg-slate-50/50">
                                <dt className="text-slate-600">Inventory Cost Value</dt>
                                <dd className="font-mono font-bold text-slate-900 tabular-nums">
                                    {fmt(stats.inventoryCostValue)}
                                </dd>
                            </div>
                            <div className="px-4 py-2.5 flex items-center justify-between">
                                <dt className="text-slate-600">Projected Retail Value (RP)</dt>
                                <dd className="font-mono font-bold text-slate-900 tabular-nums">
                                    {fmt(stats.projectedRetailValue)}
                                </dd>
                            </div>
                            <div className="px-4 py-2.5 flex items-center justify-between bg-slate-50/50">
                                <dt className="text-slate-600">Projected MRP Value</dt>
                                <dd className="font-mono font-semibold text-slate-700 tabular-nums">
                                    {fmt(stats.projectedMrpValue)}
                                </dd>
                            </div>
                            <div className="px-4 py-3 flex items-center justify-between bg-emerald-50/60">
                                <InfoTooltip text="Calculated using Retail Price (RP), not MRP: Projected Retail Value − Inventory Cost Value.">
                                    <dt className="font-bold text-emerald-800 w-fit">Projected Gross Profit</dt>
                                </InfoTooltip>
                                <dd className="font-mono font-extrabold text-emerald-700 tabular-nums">
                                    {fmt(stats.projectedGrossProfit)} ({stats.grossProfitMargin}%)
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>

                {/* Right: Brands Breakdown & Stock Alerts */}
                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                                <Tag size={17} className="text-blue-600" />
                                Brands Breakdown
                            </h2>
                            <span className="text-xs text-slate-400">
                                {brandsBreakdown.length} {brandsBreakdown.length === 1 ? "brand" : "brands"}
                            </span>
                        </div>

                        {brandsBreakdown.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                                No products assigned to this category yet.
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {brandsBreakdown.map((b) => {
                                    const widthPct = Math.max(
                                        6,
                                        Math.round(((Number(b.totalStock) || 0) / maxBrandStock) * 100)
                                    );
                                    return (
                                        <div key={b.brand} className="space-y-1 text-xs">
                                            <div className="flex items-center justify-between">
                                                <span className="font-semibold text-slate-800">
                                                    {b.brand}
                                                </span>
                                                <span className="text-slate-500 font-mono text-[11px] tabular-nums">
                                                    {b.productCount} {b.productCount === 1 ? "item" : "items"} •{" "}
                                                    <strong className="text-slate-800">{b.totalStock} pcs</strong>
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-blue-500"
                                                    style={{ width: `${widthPct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Stock Alerts */}
                    {stockAlerts.length > 0 ? (
                        <div className="pt-4 border-t border-slate-100 space-y-2.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                                <AlertTriangle size={14} />
                                Low / Out of Stock Alerts ({stockAlerts.length})
                            </h3>
                            <div className="divide-y divide-slate-100 border border-amber-200/80 rounded-xl overflow-hidden bg-amber-50/20">
                                {stockAlerts.map((item) => (
                                    <div
                                        key={item._id}
                                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                                    >
                                        <div className="min-w-0">
                                            <Link
                                                href={`/product/${item._id}`}
                                                className="font-bold text-slate-900 hover:text-blue-600 truncate block"
                                            >
                                                {item.name}
                                            </Link>
                                            <span className="text-[11px] text-slate-500">
                                                {[item.brand, item.model].filter(Boolean).join(" • ") || "Standard"}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                    item.alertType === "out_of_stock"
                                                        ? "bg-rose-50 text-rose-700 border-rose-200"
                                                        : "bg-amber-50 text-amber-800 border-amber-200"
                                                }`}
                                            >
                                                {item.stock <= 0 ? "Out of Stock" : `${item.stock} left`}
                                            </span>
                                            <Link
                                                href={`/new-purchase?productId=${item._id}`}
                                                title="Restock via New Purchase"
                                                className="btn btn-xs h-7 px-2 rounded-lg bg-white hover:bg-blue-50 text-blue-600 border border-slate-200 gap-1"
                                            >
                                                <ShoppingCart size={11} />
                                                <span>Restock</span>
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : stats.totalProducts > 0 ? (
                        <div className="pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-emerald-700 font-medium">
                            <CheckCircle2 size={15} />
                            <span>All products in this category have healthy stock levels.</span>
                        </div>
                    ) : null}
                </div>
            </section>

            {/* Edit Category Modal */}
            {isEditOpen && (
                <EditCategory
                    category={category}
                    isOpen={isEditOpen}
                    onClose={() => setIsEditOpen(false)}
                    refetch={handleCategoryUpdated}
                />
            )}
        </div>
    );
}
