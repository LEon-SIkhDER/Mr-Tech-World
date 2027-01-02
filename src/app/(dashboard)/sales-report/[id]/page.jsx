"use client";
import React, { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import toast from "react-hot-toast";
import { addMonths, format } from "date-fns";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRightLeft,
    Barcode,
    Boxes,
    Calendar,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    ExternalLink,
    FileText,
    MapPin,
    Package,
    Pencil,
    Phone,
    Printer,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Smartphone,
    Tag,
    Trash2,
    TrendingUp,
    User,
    Wallet,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import CollectDueModal from "../CollectDueModal";
import EditSaleModal from "../EditSaleModal";
import ReturnSaleModal from "../ReturnSaleModal";
import ReturnStatusBadge from "@/Components/Returns/ReturnStatusBadge";
import SendToSupplierModal from "@/Components/Modals/SendToSupplierModal";
import SettleSupplierReturnModal from "@/Components/Modals/SettleSupplierReturnModal";
import SaleInvoicePreviewModal from "@/Components/Modals/SaleInvoicePreviewModal";
import showSwal from "@/utils/showSwal";

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const fmt = (num) => {
    const val = Number(num) || 0;
    const formatted = Math.abs(val).toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
    return val < 0 ? `-৳${formatted}` : `৳${formatted}`;
};

const formatDate = (dateVal, pattern = "dd MMM yyyy") => {
    if (!dateVal) return "—";
    try {
        const dt = new Date(dateVal);
        if (Number.isNaN(dt.getTime())) return String(dateVal);
        return format(dt, pattern);
    } catch {
        return String(dateVal);
    }
};

const getPaymentStatusMeta = (status, dueAmount) => {
    const normalized = String(status || "").toLowerCase();
    if (normalized === "paid" || (Number(dueAmount) || 0) <= 0) {
        return {
            label: "Paid in Full",
            cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
            Icon: CheckCircle2,
        };
    }
    if (normalized === "partial") {
        return {
            label: "Partial Payment",
            cls: "bg-amber-50 text-amber-800 border-amber-200",
            Icon: Clock,
        };
    }
    return {
        label: "Payment Due",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
        Icon: AlertCircle,
    };
};

const getReturnStatusMeta = (status) => {
    const normalized = String(status || "none").toLowerCase();
    if (normalized === "fully_returned" || normalized === "full") {
        return {
            label: "Fully Returned",
            cls: "bg-rose-50 text-rose-700 border-rose-200",
        };
    }
    if (normalized === "replaced") {
        return {
            label: "Replaced (Warranty)",
            cls: "bg-teal-50 text-teal-700 border-teal-200",
        };
    }
    if (normalized === "partial") {
        return {
            label: "Partial Return",
            cls: "bg-amber-50 text-amber-800 border-amber-200",
        };
    }
    return null;
};

const resolveThumbUrl = (url) => {
    if (!url || typeof url !== "string" || !url.trim()) return null;
    if (url.includes("/image/upload/")) {
        return customizeImageWidth(url, 96);
    }
    return url;
};

export default function SaleDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const [copiedKey, setCopiedKey] = useState(null);
    const [itemSearch, setItemSearch] = useState("");
    const [imeiSearch, setImeiSearch] = useState("");
    const [isCollectDueOpen, setIsCollectDueOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [sendSupplierTarget, setSendSupplierTarget] = useState(null);
    const [settleSupplierTarget, setSettleSupplierTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isInvoicePreviewOpen, setIsInvoicePreviewOpen] = useState(false);

    const {
        data: sale,
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ["sale-details", id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/sales/${id}`);
            return data;
        },
        enabled: Boolean(id),
    });

    const handleCopy = async (text, key, label = "Value") => {
        if (!text) return;
        try {
            await navigator.clipboard.writeText(String(text));
            setCopiedKey(key);
            toast.success(`${label} copied`);
            setTimeout(() => {
                setCopiedKey((prev) => (prev === key ? null : prev));
            }, 1800);
        } catch {
            toast.error("Failed to copy to clipboard");
        }
    };

    const handleDeleteSale = async () => {
        if (!sale?._id || isDeleting) return;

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

        setIsDeleting(true);
        const toastId = toast.loading(`Deleting ${invoiceLabel}...`);
        try {
            const { data: res } = await axiosInstance.delete(`/sale/${encodeURIComponent(sale._id)}`);
            if (res?.success === false) {
                throw new Error(res?.message || "Failed to delete sale");
            }
            toast.success(res?.message || `${invoiceLabel} deleted and inventory restored`, { id: toastId });
            queryClient.removeQueries({ queryKey: ["sale-details", id] });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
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
            router.push("/sales-report");
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || "Failed to delete sale",
                { id: toastId }
            );
            setIsDeleting(false);
        }
    };

    const analytics = useMemo(() => {
        if (!sale) return null;

        const items = Array.isArray(sale.items) ? sale.items : [];
        const saleDateObj = sale.createdAt || sale.saleDate ? new Date(sale.createdAt || sale.saleDate) : null;
        const hasValidSaleDate = saleDateObj && !Number.isNaN(saleDateObj.getTime());
        const now = new Date();

        const saleReturns = Array.isArray(sale.returns) ? sale.returns : [];
        let totalUnits = 0;
        let returnedUnits = 0;
        let replacedUnits = 0;
        const allImeiRows = [];
        const warrantyItems = [];

        items.forEach((item, idx) => {
            const qty = Math.max(1, Number(item?.quantity) || 1);
            let netRefundedQty = 0;
            let itemReplacedQty = 0;
            const itemReturnedImeis = [];
            const itemReplacementImeis = [];

            if (saleReturns.length > 0) {
                const sProdId = item?.productId ? String(item.productId) : "";
                const sVarId = String(item?.variantId || "").trim();
                for (const sr of saleReturns) {
                    if (!sr) continue;
                    const isRep = String(sr.customerAction || "refund").toLowerCase() === "replace";
                    for (const li of Array.isArray(sr.items) ? sr.items : []) {
                        if (!li) continue;
                        const matched = Number.isInteger(li.itemIndex)
                            ? li.itemIndex === idx
                            : Boolean(sProdId && String(li.productId || "") === sProdId && (!sVarId || !li.variantId || String(li.variantId) === sVarId));
                        if (!matched) continue;
                        const lq = Math.max(0, Number(li.quantity) || 0);
                        if (isRep) itemReplacedQty += lq;
                        else netRefundedQty += lq;
                        if (Array.isArray(li.imeis)) itemReturnedImeis.push(...li.imeis);
                        if (isRep && Array.isArray(li.replacementImeis)) itemReplacementImeis.push(...li.replacementImeis);
                    }
                }
            } else if (item?.replacedQuantity !== undefined && item?.replacedQuantity !== null) {
                itemReplacedQty = Math.max(0, Number(item.replacedQuantity) || 0);
                netRefundedQty = Math.max(0, Number(item.returnedQuantity) || 0);
            } else if (String(item?.lastCustomerAction || "").toLowerCase() === "replace") {
                itemReplacedQty = Math.max(0, Number(item?.returnedQuantity) || 0);
                netRefundedQty = 0;
            } else {
                netRefundedQty = Math.max(0, Number(item?.returnedQuantity) || 0);
            }

            totalUnits += qty;
            returnedUnits += netRefundedQty;
            replacedUnits += itemReplacedQty;

            const warrantyMonths = Number(item?.warranty) || 0;
            let warrantyExpiry = null;
            let warrantyActive = false;
            if (warrantyMonths > 0 && hasValidSaleDate) {
                warrantyExpiry = addMonths(saleDateObj, warrantyMonths);
                warrantyActive = warrantyExpiry >= now;
            }

            if (warrantyMonths > 0) {
                warrantyItems.push({
                    key: `${item?.productId || "item"}-${idx}`,
                    name: item?.name || "Item",
                    variantTitle: item?.variantTitle || "",
                    warrantyMonths,
                    warrantyExpiry,
                    warrantyActive,
                });
            }

            const rawReturnedPool = itemReturnedImeis.length > 0
                ? itemReturnedImeis
                : (Array.isArray(item?.returnedImeis) ? item.returnedImeis : []);
            const returnedCounts = new Map();
            for (const ri of rawReturnedPool) {
                const k = (typeof ri === "object" && ri !== null
                    ? String(ri.imei1 || ri.imei || "")
                    : String(ri || "")
                ).trim().toLowerCase();
                if (k) returnedCounts.set(k, (returnedCounts.get(k) || 0) + 1);
            }

            const rawOrigImeis = Array.isArray(item?.imeis) ? item.imeis : [];
            const rawRepImeis = itemReplacementImeis.length > 0
                ? itemReplacementImeis
                : (Array.isArray(item?.replacementImeis) ? item.replacementImeis : []);

            const combinedImeis = [
                ...rawOrigImeis.map((im) => ({ raw: im, isReplacement: false, repRound: 0 })),
                ...rawRepImeis.map((im, rIdx) => ({ raw: im, isReplacement: true, repRound: rIdx + 1 })),
            ];

            combinedImeis.forEach(({ raw: im, isReplacement, repRound }, imIdx) => {
                const imei1 =
                    typeof im === "object" && im !== null
                        ? String(im.imei1 || im.imei || "").trim()
                        : String(im || "").trim();
                const imei2 =
                    typeof im === "object" && im !== null ? String(im.imei2 || "").trim() : "";

                if (!imei1 && !imei2) return;
                const key = imei1.toLowerCase();
                const rem = key ? (returnedCounts.get(key) || 0) : 0;
                const isReturned = rem > 0;
                if (isReturned) returnedCounts.set(key, rem - 1);

                allImeiRows.push({
                    id: `${idx}-${imIdx}-${repRound}-${imei1 || imei2}`,
                    productName: item?.name || "Item",
                    variantTitle: item?.variantTitle || "Standard",
                    imei1: imei1 || "—",
                    imei2,
                    warrantyMonths,
                    warrantyExpiry,
                    warrantyActive,
                    isReturned,
                    isReplacement,
                    repRound,
                });
            });
        });

        const activeUnits = Math.max(0, totalUnits - returnedUnits);
        const totalPayable = Number(sale.totalPayable) || 0;
        const paidAmount = Number(sale.paidAmount) || 0;
        const dueAmount = Math.max(0, Number(sale.dueAmount) || 0);
        const refundAmount = Number(sale.refundAmount) || 0;
        const deliveryFee = Number(sale.deliveryFee) || 0;
        const discountAmount = Number(sale.discountAmount) || 0;
        const subtotal = Number(sale.subtotal) || 0;
        const totalCost = Number(sale.totalCost) || 0;
        const grossProfit = Number(sale.grossProfit) || 0;
        const netRevenue = Math.max(0, totalPayable - deliveryFee - refundAmount);
        const profitMargin =
            sale.profitMargin !== undefined && sale.profitMargin !== null
                ? Number(sale.profitMargin)
                : netRevenue > 0
                  ? Math.round((grossProfit / netRevenue) * 1000) / 10
                  : 0;

        const paidPercent =
            totalPayable > 0 ? Math.min(100, Math.round((paidAmount / totalPayable) * 100)) : 100;

        const payments = Array.isArray(sale.payments) ? sale.payments : [];
        const liveReturnRecords = Array.isArray(sale.returnRecords) ? sale.returnRecords : [];
        const returns = liveReturnRecords.length > 0
            ? liveReturnRecords
            : (Array.isArray(sale.returns) ? sale.returns : []);
        const cashRefunded = sale.cashRefunded !== undefined ? Number(sale.cashRefunded) || 0 : refundAmount;
        const isExchange = Boolean(sale.isExchange || sale.saleType === "exchange");
        const exchangeSlug = sale.linkedExchange?._id || sale.exchangeId || sale.exchangeNo || null;
        const grossCashCollected = String(sale.orderStatus || "").toLowerCase() === "cancelled"
            ? 0
            : payments.length > 0
                ? roundMoney(
                    payments.reduce(
                        (sum, p) => sum + (p?.method !== "Exchange" ? Number(p?.amount) || 0 : 0),
                        0
                    )
                )
                : (sale.paymentMethod !== "Exchange" ? paidAmount : roundMoney(Number(sale.cashPaid) || 0));
        const netCollection = roundMoney(grossCashCollected - cashRefunded);
        const exchangeApplied = isExchange ? roundMoney(Math.max(0, paidAmount - grossCashCollected)) : 0;
        const priceTier =
            sale.priceType === "retailPrice" || items[0]?.priceType === "retailPrice"
                ? "Retail"
                : "MRP";

        return {
            items,
            totalUnits,
            returnedUnits,
            replacedUnits,
            activeUnits,
            totalPayable,
            paidAmount,
            grossCashCollected,
            netCollection,
            exchangeApplied,
            dueAmount,
            refundAmount,
            cashRefunded,
            deliveryFee,
            discountAmount,
            subtotal,
            totalCost,
            grossProfit,
            profitMargin,
            paidPercent,
            payments,
            returns,
            allImeiRows,
            warrantyItems,
            isExchange,
            exchangeSlug,
            priceTier,
        };
    }, [sale]);

    const filteredItems = useMemo(() => {
        if (!analytics) return [];
        const q = itemSearch.trim().toLowerCase();
        if (!q) return analytics.items;
        return analytics.items.filter((it) => {
            const haystack = [it?.name, it?.brand, it?.model, it?.variantTitle, it?.barcode, it?.category]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [analytics, itemSearch]);

    const filteredImeis = useMemo(() => {
        if (!analytics) return [];
        const q = imeiSearch.trim().toLowerCase();
        if (!q) return analytics.allImeiRows;
        return analytics.allImeiRows.filter(
            (row) =>
                row.imei1.toLowerCase().includes(q) ||
                row.imei2.toLowerCase().includes(q) ||
                row.productName.toLowerCase().includes(q) ||
                row.variantTitle.toLowerCase().includes(q)
        );
    }, [analytics, imeiSearch]);

    if (isLoading) {
        return (
            <div
                className="max-w-7xl mx-auto p-3 sm:p-6 space-y-5 animate-pulse"
                aria-label="Loading sale details"
            >
                <div className="h-9 bg-slate-200/70 rounded-xl w-full max-w-md" />
                <div className="h-32 bg-white border border-slate-200 rounded-2xl p-6" />
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {[0, 1, 2, 3].map((idx) => (
                        <div key={idx} className="h-28 bg-white border border-slate-200 rounded-2xl" />
                    ))}
                </div>
                <div className="h-64 bg-white border border-slate-200 rounded-2xl" />
            </div>
        );
    }

    if (isError || !sale || !analytics) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                    <AlertCircle size={32} aria-hidden="true" />
                </div>
                <h1 className="text-xl font-bold text-slate-900">Sale Record Not Found</h1>
                <p className="text-sm text-slate-500">
                    We could not find a sale invoice matching{" "}
                    <span className="font-mono font-semibold text-slate-700">{id}</span>.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/sales-report")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
                    >
                        <ArrowLeft size={15} aria-hidden="true" />
                        Back to Sales Report
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                        <RotateCcw size={15} aria-hidden="true" />
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    const paymentMeta = getPaymentStatusMeta(sale.paymentStatus, analytics.dueAmount);
    const PaymentIcon = paymentMeta.Icon;
    const effectiveReturnStatus =
        analytics.activeUnits > 0 &&
        (String(sale.returnStatus || "").toLowerCase() === "fully_returned" ||
            String(sale.returnStatus || "").toLowerCase() === "full")
            ? "replaced"
            : sale.returnStatus;
    const returnMeta = getReturnStatusMeta(effectiveReturnStatus);
    const hasReturns =
        Boolean(returnMeta) || analytics.returns.length > 0 || analytics.refundAmount > 0;

    return (
        <div className="max-w-7xl mx-auto p-3 sm:p-6 space-y-5 print:p-0 print:max-w-none">
            {/* Print-Only Store Header */}
            <div className="hidden print:flex items-center justify-between pb-4 border-b border-slate-300">
                <div>
                    <h2 className="text-xl font-black text-slate-900">Mr. Tech World</h2>
                    <p className="text-xs text-slate-600">Retail &amp; Wholesale Tech Gadgets • Sales Invoice</p>
                </div>
                <div className="text-right">
                    <p className="font-mono font-bold text-base text-slate-900">{sale.invoiceNo}</p>
                    <p className="text-xs text-slate-600">
                        {formatDate(sale.createdAt || sale.saleDate, "dd MMM yyyy, hh:mm a")}
                    </p>
                </div>
            </div>

            {/* Top Breadcrumb & Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
                    <Link
                        href="/sales-report"
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-blue-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md px-1 py-0.5"
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        Sales Report
                    </Link>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono font-bold text-slate-800">
                        {sale.invoiceNo || "Sale Details"}
                    </span>
                </nav>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => router.push("/sales-report")}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        Back
                    </button>

                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                    >
                        <RefreshCw size={14} aria-hidden="true" />
                        Refresh
                    </button>

                    {analytics.isExchange && analytics.exchangeSlug && (
                        <Link
                            href={`/all-exchange/${analytics.exchangeSlug}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                        >
                            <ArrowRightLeft size={14} aria-hidden="true" />
                            View Exchange
                        </Link>
                    )}

                    {analytics.dueAmount > 0 && String(sale.orderStatus || "").toLowerCase() !== "cancelled" && (
                        <button
                            type="button"
                            onClick={() => setIsCollectDueOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                        >
                            <CreditCard size={14} aria-hidden="true" />
                            Collect Due
                        </button>
                    )}

                    {!analytics.isExchange &&
                        String(sale.orderStatus || "").toLowerCase() !== "cancelled" && (
                            <button
                                type="button"
                                onClick={() => setIsEditModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                            >
                                <Pencil size={14} aria-hidden="true" />
                                Edit Sale
                            </button>
                        )}

                    {!analytics.isExchange &&
                        String(sale.orderStatus || "").toLowerCase() !== "cancelled" &&
                        analytics.activeUnits > 0 && (
                            <button
                                type="button"
                                onClick={() => setIsReturnModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                            >
                                <RotateCcw size={14} aria-hidden="true" />
                                Return Sale
                            </button>
                        )}

                    <button
                        type="button"
                        onClick={() => setIsInvoicePreviewOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                    >
                        <Printer size={14} aria-hidden="true" />
                        Print Invoice
                    </button>

                    {!analytics.isExchange && (
                        <button
                            type="button"
                            onClick={handleDeleteSale}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
                        >
                            <Trash2 size={14} aria-hidden="true" />
                            {isDeleting ? "Deleting..." : "Delete Sale"}
                        </button>
                    )}
                </div>
            </div>

            {/* Exchange Origin Notice Banner */}
            {analytics.isExchange && (
                <div className="bg-teal-50 border border-teal-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:border-slate-300">
                    <div className="flex items-start sm:items-center gap-2.5 text-xs text-teal-900">
                        <ArrowRightLeft
                            size={16}
                            aria-hidden="true"
                            className="text-teal-600 shrink-0 mt-0.5 sm:mt-0"
                        />
                        <span>
                            This sale was generated from{" "}
                            <strong className="font-semibold">
                                Exchange {sale.exchangeNo || analytics.exchangeSlug}
                            </strong>
                            . Inbound device valuation and settlements are linked with the Exchange module.
                        </span>
                    </div>
                    {analytics.exchangeSlug && (
                        <Link
                            href={`/all-exchange/${analytics.exchangeSlug}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 shrink-0 print:hidden"
                        >
                            Open Exchange
                            <ExternalLink size={12} aria-hidden="true" />
                        </Link>
                    )}
                </div>
            )}

            {/* Sale Identity Header Card */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                                <ShoppingBag size={20} aria-hidden="true" />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono tabular-nums">
                                        {sale.invoiceNo || "N/A"}
                                    </h1>
                                    {sale.invoiceNo && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleCopy(sale.invoiceNo, "invoice-no", "Invoice No")
                                            }
                                            aria-label="Copy invoice number"
                                            title="Copy invoice number"
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 text-[11px] font-medium transition-colors cursor-pointer print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                        >
                                            {copiedKey === "invoice-no" ? (
                                                <>
                                                    <Check
                                                        size={12}
                                                        aria-hidden="true"
                                                        className="text-emerald-600"
                                                    />
                                                    <span className="text-emerald-700">Copied</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy size={12} aria-hidden="true" />
                                                    <span>Copy</span>
                                                </>
                                            )}
                                        </button>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {analytics.isExchange ? "Exchange Outbound Sale" : "Direct POS Sale"} •{" "}
                                    <span className="font-medium text-slate-700">
                                        {analytics.items.length}{" "}
                                        {analytics.items.length === 1 ? "line item" : "line items"} (
                                        {analytics.totalUnits}{" "}
                                        {analytics.totalUnits === 1 ? "unit" : "units"})
                                    </span>
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${paymentMeta.cls}`}
                            >
                                <PaymentIcon size={13} aria-hidden="true" />
                                {paymentMeta.label}
                            </span>

                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                                    analytics.isExchange
                                        ? "bg-teal-50 text-teal-700 border-teal-200"
                                        : "bg-blue-50 text-blue-700 border-blue-200"
                                }`}
                            >
                                {analytics.isExchange ? (
                                    <ArrowRightLeft size={12} aria-hidden="true" />
                                ) : (
                                    <ShoppingBag size={12} aria-hidden="true" />
                                )}
                                {analytics.isExchange ? "Device Exchange" : "Direct POS"}
                            </span>

                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                                    analytics.priceTier === "Retail"
                                        ? "bg-sky-50 text-sky-700 border-sky-200"
                                        : "bg-amber-50 text-amber-800 border-amber-200"
                                }`}
                            >
                                <Tag size={12} aria-hidden="true" />
                                {analytics.priceTier} Price
                            </span>

                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200 text-xs font-semibold capitalize">
                                <CheckCircle2 size={12} aria-hidden="true" className="text-slate-500" />
                                {sale.orderStatus || "completed"}
                            </span>

                            {analytics.allImeiRows.length > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium">
                                    <Smartphone size={12} aria-hidden="true" className="text-slate-500" />
                                    IMEI Tracked
                                </span>
                            )}

                            {returnMeta && (
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${returnMeta.cls}`}
                                >
                                    <RotateCcw size={12} aria-hidden="true" />
                                    {returnMeta.label}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-x-6 gap-y-2 text-xs text-slate-600 lg:text-right border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 shrink-0">
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <Calendar size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Sale Date:</span>
                            <strong className="font-semibold text-slate-900 font-mono tabular-nums">
                                {formatDate(sale.saleDate || sale.createdAt)}
                            </strong>
                        </div>
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <Clock size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Recorded:</span>
                            <span className="font-mono tabular-nums text-slate-700">
                                {formatDate(sale.createdAt || sale.saleDate, "dd MMM yyyy, hh:mm a")}
                            </span>
                        </div>
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <CreditCard size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Method:</span>
                            <span className="font-semibold text-slate-800">
                                {sale.paymentMethod || "Cash"}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4-Column Executive KPI Strip */}
            <section
                aria-label="Sale key metrics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
            >
                {/* KPI 1: Net Sale Value */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Net Sale Value
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                            <Wallet size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {fmt(analytics.totalPayable)}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                        Subtotal {fmt(analytics.subtotal)}
                        {analytics.discountAmount > 0 ? ` • -${fmt(analytics.discountAmount)} disc` : ""}
                        {analytics.deliveryFee > 0 ? ` • +${fmt(analytics.deliveryFee)} del` : ""}
                    </p>
                </div>

                {/* KPI 2: Payment Settlement */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Payment Settlement
                        </p>
                        <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                analytics.dueAmount > 0
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-emerald-50 text-emerald-600"
                            }`}
                        >
                            <CreditCard size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <p
                            className={`text-2xl font-bold font-mono tabular-nums ${
                                analytics.netCollection < 0
                                    ? "text-rose-600"
                                    : analytics.netCollection === 0 && analytics.cashRefunded > 0
                                        ? "text-slate-400"
                                        : "text-slate-900"
                            }`}
                        >
                            {fmt(analytics.netCollection)}
                        </p>
                        <span
                            className={`text-xs font-semibold font-mono tabular-nums ${
                                analytics.dueAmount > 0 ? "text-rose-600" : "text-emerald-600"
                            }`}
                        >
                            {analytics.dueAmount > 0 ? `Due ${fmt(analytics.dueAmount)}` : "Settled"}
                        </span>
                    </div>
                    <div className="mt-2.5 space-y-1">
                        <div
                            role="progressbar"
                            aria-label="Payment collection progress"
                            aria-valuenow={analytics.paidPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
                        >
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                    analytics.dueAmount > 0 ? "bg-amber-500" : "bg-emerald-500"
                                }`}
                                style={{ width: `${analytics.paidPercent}%` }}
                            />
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {analytics.cashRefunded > 0 ? (
                                <>
                                    Paid {fmt(analytics.grossCashCollected)} • Refunded{" "}
                                    <span className="text-rose-600 font-semibold">-{fmt(analytics.cashRefunded)}</span>
                                </>
                            ) : analytics.exchangeApplied > 0 ? (
                                <>
                                    Cash {fmt(analytics.grossCashCollected)} • Exchange {fmt(analytics.exchangeApplied)}
                                </>
                            ) : (
                                <>
                                    {analytics.paidPercent}% collected • {analytics.payments.length}{" "}
                                    {analytics.payments.length === 1 ? "entry" : "entries"}
                                </>
                            )}
                        </p>
                    </div>
                </div>

                {/* KPI 3: Units & Fulfillment */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Units 
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                            <Boxes size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {analytics.totalUnits}{" "}
                        <span className="text-sm font-semibold text-slate-500 font-sans">
                            {analytics.totalUnits === 1 ? "Unit" : "Units"} across{" "}
                            {analytics.items.length}{" "}
                            {analytics.items.length === 1 ? "Item" : "Items"}
                        </span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold font-mono tabular-nums">
                            {analytics.activeUnits} Active
                        </span>
                        {analytics.returnedUnits > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold font-mono tabular-nums">
                                {analytics.returnedUnits} Returned
                            </span>
                        )}
                        {analytics.allImeiRows.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold font-mono tabular-nums">
                                {analytics.allImeiRows.length} IMEIs
                            </span>
                        )}
                    </div>
                </div>

                {/* KPI 4: Net Profit & Margin (Internal Only - Hidden on Print) */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:hidden">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Net Profit &amp; Margin
                        </p>
                        <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                analytics.grossProfit < 0
                                    ? "bg-rose-50 text-rose-600"
                                    : "bg-teal-50 text-teal-700"
                            }`}
                        >
                            <TrendingUp size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p
                        className={`mt-2.5 text-2xl font-bold font-mono tabular-nums ${
                            analytics.grossProfit < 0 ? "text-rose-600" : "text-teal-700"
                        }`}
                    >
                        {analytics.grossProfit > 0 ? "+" : ""}
                        {fmt(analytics.grossProfit)}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                        COGS {fmt(analytics.totalCost)} • Margin {analytics.profitMargin}%
                    </p>
                </div>
            </section>

            {/* 2-Column Customer & Deal Context Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Customer Profile Card */}
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <User size={16} aria-hidden="true" className="text-blue-600" />
                                Customer Profile
                            </h2>
                            <span className="px-2.5 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200 text-[11px] font-semibold">
                                {sale.customer?.phone ? "Registered" : "Walk-In"}
                            </span>
                        </div>

                        <div className="space-y-2.5 text-xs">
                            <div className="text-base font-bold text-slate-900">
                                {sale.customer?.name || "Walk-In Customer"}
                            </div>

                            <div className="flex items-center gap-2 text-slate-600">
                                <Phone size={14} aria-hidden="true" className="text-slate-400 shrink-0" />
                                {sale.customer?.phone ? (
                                    <div className="inline-flex items-center gap-1.5 font-mono text-slate-800">
                                        <span>{sale.customer.phone}</span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleCopy(sale.customer.phone, "cust-phone", "Phone")
                                            }
                                            aria-label="Copy customer phone"
                                            className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                        >
                                            {copiedKey === "cust-phone" ? (
                                                <Check
                                                    size={12}
                                                    aria-hidden="true"
                                                    className="text-emerald-600"
                                                />
                                            ) : (
                                                <Copy size={12} aria-hidden="true" />
                                            )}
                                        </button>
                                    </div>
                                ) : (
                                    <span className="text-slate-400 italic">No phone provided</span>
                                )}
                            </div>

                            {sale.customer?.address && (
                                <div className="flex items-start gap-2 text-slate-600">
                                    <MapPin
                                        size={14}
                                        aria-hidden="true"
                                        className="text-slate-400 shrink-0 mt-0.5"
                                    />
                                    <span>{sale.customer.address}</span>
                                </div>
                            )}

                            {sale.customer?.nid && (
                                <div className="flex items-center gap-2 text-slate-600">
                                    <FileText
                                        size={14}
                                        aria-hidden="true"
                                        className="text-slate-400 shrink-0"
                                    />
                                    <span>NID:</span>
                                    <span className="font-mono text-slate-800">{sale.customer.nid}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {sale.customerSummary && (
                        <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs print:hidden">
                            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                                    Orders
                                </span>
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                    {sale.customerSummary.totalOrders}
                                </span>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                                    Lifetime Spend
                                </span>
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                    {fmt(sale.customerSummary.totalSpent)}
                                </span>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                                    Total Due
                                </span>
                                <span
                                    className={`font-mono font-bold tabular-nums ${
                                        sale.customerSummary.totalDue > 0
                                            ? "text-rose-600"
                                            : "text-emerald-700"
                                    }`}
                                >
                                    {fmt(sale.customerSummary.totalDue)}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Context Card: Inbound Exchange Device OR Warranty & Channel Overview */}
                <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 flex flex-col justify-between gap-4">
                    {analytics.isExchange && sale.exchangeDevice ? (
                        <>
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <ArrowRightLeft
                                        size={16}
                                        aria-hidden="true"
                                        className="text-teal-600"
                                    />
                                    Inbound Exchange Device (Customer → Shop)
                                </h2>
                                {analytics.exchangeSlug && (
                                    <Link
                                        href={`/all-exchange/${analytics.exchangeSlug}`}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 print:hidden"
                                    >
                                        View Record
                                        <ExternalLink size={12} aria-hidden="true" />
                                    </Link>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                                    <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                                        Device &amp; Variant
                                    </span>
                                    <p className="font-bold text-slate-900 text-sm">
                                        {sale.exchangeDevice.productName || "Exchange Device"}
                                    </p>
                                    <p className="text-slate-600">
                                        {sale.exchangeDevice.variantTitle || "Standard"} •{" "}
                                        <span className="capitalize">
                                            {sale.exchangeDevice.condition || "used"}
                                        </span>
                                    </p>
                                </div>

                                <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 p-3 space-y-1">
                                    <span className="text-[10px] font-semibold uppercase text-teal-700 block">
                                        Exchange Credit Applied
                                    </span>
                                    <p className="font-mono font-bold text-teal-900 text-lg tabular-nums">
                                        {fmt(sale.exchangeCredit || sale.exchangeDevice.exchangeValue)}
                                    </p>
                                    <p className="text-teal-700">
                                        Ref:{" "}
                                        <span className="font-mono font-semibold">
                                            {sale.exchangeDevice.purchaseInvoiceNo ||
                                                sale.exchangeNo ||
                                                "—"}
                                        </span>
                                    </p>
                                </div>
                            </div>

                            {(sale.exchangeDevice.imei1 || sale.exchangeDevice.imei2) && (
                                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
                                    <span className="text-slate-500 font-medium">Inbound IMEIs:</span>
                                    {sale.exchangeDevice.imei1 && (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800">
                                            <span>IMEI 1: {sale.exchangeDevice.imei1}</span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleCopy(
                                                        sale.exchangeDevice.imei1,
                                                        "ex-im1",
                                                        "Exchange IMEI 1"
                                                    )
                                                }
                                                aria-label="Copy inbound IMEI 1"
                                                className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                            >
                                                {copiedKey === "ex-im1" ? (
                                                    <Check
                                                        size={12}
                                                        aria-hidden="true"
                                                        className="text-emerald-600"
                                                    />
                                                ) : (
                                                    <Copy size={12} aria-hidden="true" />
                                                )}
                                            </button>
                                        </span>
                                    )}
                                    {sale.exchangeDevice.imei2 && (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800">
                                            <span>IMEI 2: {sale.exchangeDevice.imei2}</span>
                                        </span>
                                    )}
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <ShieldCheck
                                        size={16}
                                        aria-hidden="true"
                                        className="text-blue-600"
                                    />
                                    Order &amp; Warranty Coverage
                                </h2>
                                <span className="text-xs text-slate-500 font-medium">
                                    {analytics.warrantyItems.length}{" "}
                                    {analytics.warrantyItems.length === 1
                                        ? "covered item"
                                        : "covered items"}
                                </span>
                            </div>

                            {analytics.warrantyItems.length === 0 ? (
                                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-500">
                                    No manufacturer or shop warranty period is attached to the items in
                                    this order.
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                                    {analytics.warrantyItems.map((wi) => (
                                        <div
                                            key={wi.key}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-semibold text-slate-900 truncate">
                                                    {wi.name}
                                                </p>
                                                {wi.variantTitle && (
                                                    <p className="text-[11px] text-slate-500 truncate">
                                                        {wi.variantTitle}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono font-semibold text-slate-700">
                                                    {wi.warrantyMonths} Mo
                                                </span>
                                                {wi.warrantyExpiry && (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-md border font-medium ${
                                                            wi.warrantyActive
                                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                : "bg-slate-100 text-slate-500 border-slate-200"
                                                        }`}
                                                    >
                                                        {wi.warrantyActive ? "Valid until " : "Expired "}
                                                        {formatDate(wi.warrantyExpiry)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                <span>
                                    Channel:{" "}
                                    <strong className="text-slate-800">Direct POS Checkout</strong>
                                </span>
                                <span>
                                    Pricing Tier:{" "}
                                    <strong className="text-slate-800">{analytics.priceTier}</strong>
                                </span>
                            </div>
                        </>
                    )}
                </div>
            </section>

            {/* Sold Items Breakdown Table */}
            <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Package size={16} aria-hidden="true" className="text-blue-600" />
                            Sold Items Breakdown
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                {analytics.items.length}
                            </span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Line-by-line sold products, pricing, warranty coverage, and internal margin.
                        </p>
                    </div>

                    {analytics.items.length > 4 && (
                        <div className="relative w-full sm:w-64 print:hidden">
                            <Search
                                size={14}
                                aria-hidden="true"
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="text"
                                value={itemSearch}
                                onChange={(e) => setItemSearch(e.target.value)}
                                placeholder="Filter items or barcode..."
                                aria-label="Filter sold items or barcode"
                                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                            />
                            {itemSearch && (
                                <button
                                    type="button"
                                    onClick={() => setItemSearch("")}
                                    aria-label="Clear item filter"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                    <X size={13} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                <th className="py-3 px-4 font-semibold w-10">#</th>
                                <th className="py-3 px-4 font-semibold">Product &amp; Variant</th>
                                <th className="py-3 px-4 font-semibold">Barcode</th>
                                <th className="py-3 px-4 font-semibold">Warranty</th>
                                <th className="py-3 px-4 font-semibold text-right">Unit Price</th>
                                <th className="py-3 px-4 font-semibold text-center">Qty</th>
                                <th className="py-3 px-4 font-semibold text-right">Line Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-500">
                                        No items match your filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item, idx) => {
                                    const thumbUrl = resolveThumbUrl(item.resolvedImage || item.image);
                                    const qty = Math.max(1, Number(item.quantity) || 1);
                                    const returnedQty = Math.max(0, Number(item.returnedQuantity) || 0);
                                    const lineTotal =
                                        Number(item.total ?? (Number(item.unitPrice) || 0) * qty) || 0;
                                    const hasProfit =
                                        item.lineProfit !== undefined && item.lineProfit !== null;

                                    return (
                                        <tr
                                            key={`${item.productId || "it"}-${item.variantId || idx}-${idx}`}
                                            className="hover:bg-slate-50/70 transition-colors"
                                        >
                                            <td className="py-3.5 px-4 font-mono text-slate-400 tabular-nums align-top">
                                                {idx + 1}
                                            </td>
                                            <td className="py-3.5 px-4 align-top">
                                                <div className="flex items-start gap-3">
                                                    <div className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                                        {thumbUrl ? (
                                                            /* eslint-disable-next-line @next/next/no-img-element */
                                                            <img
                                                                src={thumbUrl}
                                                                alt={item.name || "Product"}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <Package
                                                                size={18}
                                                                aria-hidden="true"
                                                                className="text-slate-300"
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 space-y-1">
                                                        {item.productId ? (
                                                            <Link
                                                                href={`/product/${item.productId}`}
                                                                className="font-semibold text-slate-900 hover:text-blue-600 text-sm transition-colors inline-flex items-center gap-1"
                                                            >
                                                                <span>{item.name || "Item"}</span>
                                                                <ExternalLink
                                                                    size={11}
                                                                    aria-hidden="true"
                                                                    className="text-slate-400 print:hidden"
                                                                />
                                                            </Link>
                                                        ) : (
                                                            <div className="font-semibold text-slate-900 text-sm">
                                                                {item.name || "Item"}
                                                            </div>
                                                        )}
                                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                                            {item.brand && <span>{item.brand}</span>}
                                                            {item.model && (
                                                                <span>
                                                                    {item.brand ? "• " : ""}
                                                                    {item.model}
                                                                </span>
                                                            )}
                                                            {item.variantTitle && (
                                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                                                                    {item.variantTitle}
                                                                </span>
                                                            )}
                                                            {item.category && (
                                                                <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-100 text-blue-700">
                                                                    {item.category}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4 align-top">
                                                {item.barcode ? (
                                                    <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg">
                                                        <Barcode
                                                            size={13}
                                                            aria-hidden="true"
                                                            className="text-slate-400"
                                                        />
                                                        <span>{item.barcode}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleCopy(
                                                                    item.barcode,
                                                                    `bar-${idx}`,
                                                                    "Barcode"
                                                                )
                                                            }
                                                            aria-label={`Copy barcode ${item.barcode}`}
                                                            className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                        >
                                                            {copiedKey === `bar-${idx}` ? (
                                                                <Check
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-emerald-600"
                                                                />
                                                            ) : (
                                                                <Copy size={12} aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 align-top">
                                                {Number(item.warranty) > 0 ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                                                        <ShieldCheck size={12} aria-hidden="true" />
                                                        {item.warranty} Mo
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">None</span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-right align-top font-mono tabular-nums">
                                                <div className="font-semibold text-slate-900">
                                                    {fmt(item.unitPrice)}
                                                </div>
                                                {item.resolvedUnitCost !== undefined && (
                                                    <div className="text-[11px] text-slate-400 mt-0.5 print:hidden">
                                                        Cost: {fmt(item.resolvedUnitCost)}
                                                        {Number(item.resolvedExtraUnitCost) > 0 && Number(item.resolvedBaseUnitCost) > 0 && (
                                                            <span className="block text-[10px] text-slate-400">
                                                                ({fmt(item.resolvedBaseUnitCost)} + {fmt(item.resolvedExtraUnitCost)} extra)
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-center align-top font-mono tabular-nums">
                                                <div className="font-bold text-slate-900">{qty}</div>
                                                {returnedQty > 0 && (
                                                    <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                                                        {returnedQty} Ret
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-right align-top font-mono tabular-nums">
                                                <div className="font-bold text-slate-900">
                                                    {fmt(lineTotal)}
                                                </div>
                                                {hasProfit && (
                                                    <div
                                                        className={`text-[11px] font-semibold mt-0.5 print:hidden ${
                                                            Number(item.lineProfit) < 0
                                                                ? "text-rose-600"
                                                                : "text-teal-700"
                                                        }`}
                                                    >
                                                        {Number(item.lineProfit) >= 0 ? "+" : ""}
                                                        {fmt(item.lineProfit)} profit
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                        <tfoot>
                            <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                                <td colSpan={5} className="py-3 px-4 text-right text-xs">
                                    Items Subtotal ({analytics.items.length}{" "}
                                    {analytics.items.length === 1 ? "Line" : "Lines"})
                                </td>
                                <td className="py-3 px-4 text-center font-mono tabular-nums text-xs">
                                    {analytics.totalUnits}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-sm">
                                    {fmt(analytics.subtotal)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </section>

            {/* Hardware IMEI / Serial Registry */}
            {analytics.allImeiRows.length > 0 && (
                <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Smartphone size={16} aria-hidden="true" className="text-blue-600" />
                                Hardware IMEI / Serial Registry
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                    {analytics.allImeiRows.length}
                                </span>
                            </h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Individual serialized units dispatched on this invoice.
                            </p>
                        </div>

                        {analytics.allImeiRows.length > 5 && (
                            <div className="relative w-full lg:w-64 print:hidden">
                                <Search
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    type="text"
                                    value={imeiSearch}
                                    onChange={(e) => setImeiSearch(e.target.value)}
                                    placeholder="Search IMEI or product..."
                                    aria-label="Search IMEI or product"
                                    className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                                />
                                {imeiSearch && (
                                    <button
                                        type="button"
                                        onClick={() => setImeiSearch("")}
                                        aria-label="Clear IMEI search"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                    >
                                        <X size={13} aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                    <th className="py-2.5 px-4 font-semibold w-10">#</th>
                                    <th className="py-2.5 px-4 font-semibold">Product &amp; Variant</th>
                                    <th className="py-2.5 px-4 font-semibold">IMEI 1</th>
                                    <th className="py-2.5 px-4 font-semibold">IMEI 2</th>
                                    <th className="py-2.5 px-4 font-semibold">Warranty Until</th>
                                    <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredImeis.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-6 text-center text-slate-500">
                                            No IMEIs match your search.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredImeis.map((row, idx) => (
                                        <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="py-3 px-4 font-mono text-slate-400 tabular-nums">
                                                {idx + 1}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-slate-900">
                                                        {row.productName}
                                                    </span>
                                                    {row.isReplacement && (
                                                        <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">
                                                            Replacement #{row.repRound}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    {row.variantTitle}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 font-mono text-slate-900">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <span>{row.imei1}</span>
                                                    {row.imei1 !== "—" && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleCopy(row.imei1, `im1-${row.id}`, "IMEI 1")
                                                            }
                                                            aria-label={`Copy IMEI ${row.imei1}`}
                                                            className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                        >
                                                            {copiedKey === `im1-${row.id}` ? (
                                                                <Check
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-emerald-600"
                                                                />
                                                            ) : (
                                                                <Copy size={12} aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 font-mono text-slate-700">
                                                {row.imei2 ? (
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <span>{row.imei2}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleCopy(row.imei2, `im2-${row.id}`, "IMEI 2")
                                                            }
                                                            aria-label={`Copy IMEI 2 ${row.imei2}`}
                                                            className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                        >
                                                            {copiedKey === `im2-${row.id}` ? (
                                                                <Check
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-emerald-600"
                                                                />
                                                            ) : (
                                                                <Copy size={12} aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 text-slate-600 font-mono tabular-nums">
                                                {row.warrantyExpiry
                                                    ? formatDate(row.warrantyExpiry)
                                                    : "No warranty"}
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <span
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                                                        row.isReturned
                                                            ? "bg-rose-50 text-rose-700 border-rose-200"
                                                            : "bg-sky-50 text-sky-700 border-sky-200"
                                                    }`}
                                                >
                                                    {row.isReturned ? "Returned" : "Sold"}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* 2-Column Payment Ledger & Financial Summary */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Payment Ledger */}
                <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden flex flex-col">
                    <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <CreditCard size={16} aria-hidden="true" className="text-blue-600" />
                            Payment Ledger
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                {analytics.payments.length}
                            </span>
                        </h2>
                    </div>

                    {analytics.payments.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 flex-1 flex items-center justify-center">
                            No payment entries recorded for this sale.
                        </div>
                    ) : (
                        <div className="overflow-x-auto flex-1">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                        <th className="py-2.5 px-4 font-semibold">Payment ID</th>
                                        <th className="py-2.5 px-4 font-semibold">Date</th>
                                        <th className="py-2.5 px-4 font-semibold">Method</th>
                                        <th className="py-2.5 px-4 font-semibold">Note</th>
                                        <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {analytics.payments.map((pay, idx) => (
                                        <tr
                                            key={`${pay.paymentId || idx}-${idx}`}
                                            className="hover:bg-slate-50/70 transition-colors"
                                        >
                                            <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                                                {pay.paymentId || `PAY-${idx + 1}`}
                                            </td>
                                            <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                                {formatDate(pay.date || sale.createdAt)}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span
                                                    className={`px-2 py-0.5 rounded-md font-medium ${
                                                        pay.method === "Exchange"
                                                            ? "bg-teal-50 text-teal-700 border border-teal-200"
                                                            : "bg-slate-100 text-slate-700"
                                                    }`}
                                                >
                                                    {pay.method || "Cash"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-slate-600">
                                                {pay.note || "—"}
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                                {fmt(pay.amount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Financial & Settlement Summary */}
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 space-y-4">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <FileText size={16} aria-hidden="true" className="text-blue-600" />
                        Financial &amp; Settlement Summary
                    </h2>

                    <dl className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between text-slate-600">
                            <dt>
                                Goods Subtotal ({analytics.totalUnits}{" "}
                                {analytics.totalUnits === 1 ? "unit" : "units"})
                            </dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {fmt(analytics.subtotal)}
                            </dd>
                        </div>

                        {analytics.discountAmount > 0 && (
                            <div className="flex items-center justify-between text-rose-600 font-medium">
                                <dt>
                                    Discount (
                                    {sale.discountType === "percent"
                                        ? `${sale.discountValue || 0}%`
                                        : "Flat"}
                                    )
                                </dt>
                                <dd className="font-mono tabular-nums">
                                    - {fmt(analytics.discountAmount)}
                                </dd>
                            </div>
                        )}

                        {analytics.deliveryFee > 0 && (
                            <div className="flex items-center justify-between text-slate-600">
                                <dt>Delivery Fee</dt>
                                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                    + {fmt(analytics.deliveryFee)}
                                </dd>
                            </div>
                        )}

                        <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-sm font-bold text-slate-900">
                            <dt>Total Payable</dt>
                            <dd className="font-mono tabular-nums text-blue-700">
                                {fmt(analytics.totalPayable)}
                            </dd>
                        </div>

                        <div className="flex items-center justify-between text-emerald-700 font-semibold">
                            <dt>Total Paid / Collected</dt>
                            <dd className="font-mono tabular-nums">{fmt(analytics.paidAmount)}</dd>
                        </div>

                        {Number(sale.changeDue) > 0 && (
                            <div className="flex items-center justify-between text-blue-600 font-medium">
                                <dt>Change Returned</dt>
                                <dd className="font-mono tabular-nums">{fmt(sale.changeDue)}</dd>
                            </div>
                        )}

                        {analytics.refundAmount > 0 && (
                            <div className="flex items-center justify-between text-rose-600 font-semibold">
                                <dt>Refunded Amount</dt>
                                <dd className="font-mono tabular-nums">
                                    - {fmt(analytics.refundAmount)}
                                </dd>
                            </div>
                        )}

                        <div className="pt-2.5 border-t border-dashed border-slate-200 space-y-1.5 print:hidden">
                            <div className="flex items-center justify-between text-slate-500">
                                <dt>Total Cost (COGS)</dt>
                                <dd className="font-mono font-semibold text-slate-700 tabular-nums">
                                    {fmt(roundMoney(analytics.totalCost))}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between font-bold">
                                <dt className="text-slate-700">Net Profit ({analytics.profitMargin}%)</dt>
                                <dd
                                    className={`font-mono tabular-nums ${
                                        analytics.grossProfit < 0 ? "text-rose-600" : "text-teal-700"
                                    }`}
                                >
                                    {analytics.grossProfit > 0 ? "+" : ""}
                                    {fmt(analytics.grossProfit)}
                                </dd>
                            </div>
                        </div>
                    </dl>

                    <div
                        className={`rounded-xl border px-4 py-3 flex items-center justify-between ${
                            analytics.dueAmount > 0
                                ? "bg-rose-50 border-rose-200 text-rose-800"
                                : "bg-emerald-50 border-emerald-200 text-emerald-800"
                        }`}
                    >
                        <span className="text-xs font-semibold">
                            {analytics.dueAmount > 0 ? "Outstanding Customer Due" : "Settled in Full"}
                        </span>
                        <span className="text-base font-bold font-mono tabular-nums">
                            {fmt(analytics.dueAmount)}
                        </span>
                    </div>
                </div>
            </section>

            {/* Conditional Customer Return History */}
            {hasReturns && (
                <section className="bg-white border border-rose-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <RotateCcw size={16} aria-hidden="true" className="text-rose-600" />
                            Customer Return History
                        </h2>
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            {returnMeta && (
                                <span
                                    className={`px-2.5 py-0.5 rounded-full border ${returnMeta.cls}`}
                                >
                                    {returnMeta.label}
                                </span>
                            )}
                            <span className="font-mono text-rose-700 tabular-nums">
                                Cash Refunded: {fmt(analytics.cashRefunded)}
                            </span>
                        </div>
                    </div>

                    {analytics.returns.length > 0 ? (
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                            {analytics.returns.map((ret, rIdx) => (
                                <div
                                    key={`${ret.returnNo || ret.returnId || "ret"}-${rIdx}`}
                                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40"
                                >
                                    <div className="space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="font-semibold text-slate-900 font-mono">
                                                {ret.returnNo || ret.returnId || `Return #${rIdx + 1}`}
                                            </p>
                                            {ret.productName && (
                                                <span className="font-semibold text-slate-700">
                                                    • {ret.productName} ({ret.variantTitle || "Standard"} × {ret.quantity || 1})
                                                </span>
                                            )}
                                            {ret.status ? (
                                                <ReturnStatusBadge
                                                    status={ret.status}
                                                    resolutionType={ret.supplierResolution?.resolutionType}
                                                />
                                            ) : (
                                                ret.restock !== undefined && (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                                            ret.restock
                                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                : "bg-slate-100 text-slate-600 border-slate-200"
                                                        }`}
                                                    >
                                                        {ret.restock ? "Restocked" : "Not Restocked"}
                                                    </span>
                                                )
                                            )}
                                        </div>
                                        <p className="text-slate-500">
                                            {formatDate(ret.returnDate || ret.date)} •{" "}
                                            {ret.reason || "Customer return"}
                                            {ret.customerAction === "replace" ? " • Product Replaced" : ""}
                                            {Number(ret.dueAdjusted) > 0 ? ` • Due offset: ${fmt(ret.dueAdjusted)}` : ""}
                                            {Number(ret.cashRefunded) > 0 ? ` • Cash refund: ${fmt(ret.cashRefunded)}` : ""}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2.5 self-end sm:self-center">
                                        {ret.status === "pending_supplier_return" && (ret._id || ret.returnNo) && (
                                            <button
                                                type="button"
                                                onClick={() => setSendSupplierTarget(ret)}
                                                className="btn btn-xs h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1 cursor-pointer print:hidden"
                                            >
                                                <Send size={11} />
                                                Send to Supplier
                                            </button>
                                        )}
                                        {ret.status === "sent_to_supplier" && (ret._id || ret.returnNo) && (
                                            <div className="flex items-center gap-1.5 print:hidden">
                                                {(ret.productIdStr || ret.items?.[0]?.productId) && (
                                                    <Link
                                                        href={`/new-purchase?productId=${encodeURIComponent(
                                                            ret.productIdStr || ret.items?.[0]?.productId
                                                        )}${
                                                            ret.supplierIdStr || ret.supplierId
                                                                ? `&supplierId=${encodeURIComponent(ret.supplierIdStr || ret.supplierId)}`
                                                                : ""
                                                        }`}
                                                        className="btn btn-xs h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1"
                                                    >
                                                        <ShoppingCart size={11} />
                                                        Take Back
                                                    </Link>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setSettleSupplierTarget(ret)}
                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                >
                                                    <RotateCcw size={11} />
                                                    Refund/Loss
                                                </button>
                                            </div>
                                        )}
                                        <span className="font-mono font-bold text-rose-600 tabular-nums">
                                            {ret.customerAction === "replace"
                                                ? "Replaced"
                                                : fmt(ret.cashRefunded ?? ret.refundAmount)}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-500">
                            Return status is marked as{" "}
                            <span className="font-semibold capitalize">{sale.returnStatus}</span>.
                        </p>
                    )}
                </section>
            )}

            {/* Print-Only Footer */}
            <div className="hidden print:block pt-10 text-center text-xs text-slate-400 border-t border-slate-200 mt-8">
                <p>Computer Generated Sales Invoice — Mr. Tech World</p>
                <p className="mt-1">Generated on {format(new Date(), "dd MMM yyyy, hh:mm a")}</p>
            </div>

            <CollectDueModal
                key={isCollectDueOpen ? sale._id : "closed"}
                sale={sale}
                isOpen={isCollectDueOpen}
                onClose={() => setIsCollectDueOpen(false)}
                onCollected={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sale-details", id] }),
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                        queryClient.invalidateQueries({ queryKey: ["exchanges-list"] }),
                        queryClient.invalidateQueries({ queryKey: ["exchange-details"] }),
                    ]);
                }}
            />

            <EditSaleModal
                key={isEditModalOpen ? `edit-${sale._id}-${sale.updatedAt || ""}` : "edit-closed"}
                sale={sale}
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                onUpdated={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sale-details", id] }),
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                    ]);
                }}
            />

            <ReturnSaleModal
                key={isReturnModalOpen ? `ret-${sale._id}` : "ret-closed"}
                sale={sale}
                isOpen={isReturnModalOpen}
                onClose={() => setIsReturnModalOpen(false)}
                onReturned={async () => {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ["sale-details", id] }),
                        queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                        queryClient.invalidateQueries({ queryKey: ["products"] }),
                        queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                        queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                    ]);
                }}
            />
            <SendToSupplierModal
                key={sendSupplierTarget ? `sale-send-${sendSupplierTarget._id || sendSupplierTarget.returnNo}` : "sale-send-closed"}
                isOpen={Boolean(sendSupplierTarget)}
                onClose={() => setSendSupplierTarget(null)}
                initialRecord={sendSupplierTarget}
                onSent={() => refetch()}
            />
            <SettleSupplierReturnModal
                key={settleSupplierTarget ? `sale-det-${settleSupplierTarget._id || settleSupplierTarget.returnNo}` : "sale-det-closed"}
                isOpen={Boolean(settleSupplierTarget)}
                onClose={() => setSettleSupplierTarget(null)}
                returnRecord={settleSupplierTarget}
                onSettled={() => refetch()}
            />
            <SaleInvoicePreviewModal
                isOpen={isInvoicePreviewOpen}
                sale={sale}
                onClose={() => setIsInvoicePreviewOpen(false)}
            />
        </div>
    );
}
