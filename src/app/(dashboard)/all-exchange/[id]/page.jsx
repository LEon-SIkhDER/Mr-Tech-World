"use client";
import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import Link from "next/link";
import { format } from "date-fns";
import toast from "react-hot-toast";
import showSwal from "@/utils/showSwal";
import { ArrowLeft, ArrowRightLeft, Printer, Edit, DollarSign, CheckCircle2, AlertCircle, Wrench, Trash2, User, Phone, MapPin, CreditCard, Smartphone, Package, FileText, BatteryCharging, ShieldAlert, Clock, Tag, Barcode, RotateCcw, Image as ImageIcon, ExternalLink, Check, X } from "lucide-react";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import EditExchangeModal from "../EditExchangeModal";
import SettleDueModal from "../SettleDueModal";
import CompleteRepairModal from "../CompleteRepairModal";

const getOptionBadgeClass = (optionId) => {
    switch (optionId) {
        case 1:
            return "bg-teal-50 text-teal-800 border-teal-200";
        case 2:
            return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case 3:
            return "bg-teal-50 text-teal-700 border-teal-200";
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

const formatImeiPair = (imeiObj) => {
    if (!imeiObj) return "";
    if (typeof imeiObj === "object") {
        return [imeiObj.imei1, imeiObj.imei2].filter(Boolean).join(" / ");
    }
    return String(imeiObj);
};

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const isDueSettlementTransaction = (tx) => {
    const hasExplicitRemaining =
        tx?.remainingDue !== null &&
        tx?.remainingDue !== undefined &&
        tx?.remainingDue !== "" &&
        Number.isFinite(Number(tx.remainingDue));
    if (hasExplicitRemaining) return true;

    const text = `${tx?.description || ""} ${tx?.note || ""} ${tx?.title || ""} ${tx?.type || ""}`.toLowerCase();
    return text.includes("due settlement") || text.includes("settlement");
};

export default function ExchangeDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isSettleOpen, setIsSettleOpen] = useState(false);
    const [isCompleteRepairOpen, setIsCompleteRepairOpen] = useState(false);
    const [previewPhoto, setPreviewPhoto] = useState(null);

    const {data: exchange,isLoading,isError,error,refetch} = useQuery({
        queryKey: ["exchange-details", id],
        queryFn: async () => {
            try {
                const { data } = await axiosInstance.get(`/exchanges/${id}`);
                return data;
            } catch (err) {
                const status = err?.response?.status;
                const msg = err?.response?.data?.message;
                // Fallback if backend mounted getExchangeById at /exchange/:id instead of /exchanges/:id
                if (status === 404 && msg !== "Exchange record not found") {
                    const { data } = await axiosInstance.get(`/exchange/${id}`);
                    return data;
                }
                throw err;
            }
        },
        enabled: Boolean(id)
    });

    const formatCurrency = (val) => {
        const num = Number(val) || 0;
        return `৳${num.toLocaleString("en-BD", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
    };

    const formatDateTime = (dateVal) => {
        if (!dateVal) return "—";
        try {
            return format(new Date(dateVal), "dd MMM yyyy, hh:mm a");
        } catch {
            return String(dateVal);
        }
    };

    const refreshAll = async () => {
        queryClient.invalidateQueries({ queryKey: ["exchanges-list"] });
        queryClient.invalidateQueries({ queryKey: ["products"] });
        queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["sales-report"] });
        await refetch();
    };

    const handleDelete = async () => {
        if (!exchange) return;
        const label = exchange.exchangeNo || exchange.invoiceNo || exchange.productName || "this exchange";
        const result = await showSwal({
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
            await axiosInstance.delete(`/exchange/${exchange._id}`);
            toast.success("Exchange record deleted successfully", { id: toastId });
            queryClient.invalidateQueries({ queryKey: ["exchanges-list"] });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
            queryClient.invalidateQueries({ queryKey: ["sales-report"] });
            router.push("/all-exchange");
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to delete exchange record", {
                id: toastId
            });
        }
    };

    if (isLoading) {
        return (
            <div className="p-8 max-w-6xl mx-auto flex flex-col items-center justify-center min-h-[55vh] gap-3">
                <span className="loading loading-spinner loading-lg text-teal-800" />
                <p className="text-sm font-medium text-slate-500">Loading exchange details...</p>
            </div>
        );
    }

    if (isError || !exchange) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                    <AlertCircle size={32} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Exchange Record Not Found</h2>
                <p className="text-sm text-slate-500">
                    {error?.response?.data?.message ||
                        `We could not find an exchange record matching identifier: ${id}.`}
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button type="button" onClick={() => router.push("/all-exchange")} className="btn btn-sm btn-outline gap-2 rounded-xl cursor-pointer">
                        <ArrowLeft size={16} /> Back to All Exchanges
                    </button>
                    <button type="button" onClick={() => refetch()} className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none gap-2 rounded-xl cursor-pointer">
                        <RotateCcw size={16} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    const exchangeCode =
        exchange.exchangeNo ||
        exchange.invoiceNo ||
        `EX-${String(exchange._id || id).slice(-6).toUpperCase()}`;

    const totalDue = Math.max(0, Number(exchange.totalDue) || 0);
    const customerDue = Math.max(0, Number(exchange.customerDue) || 0);
    const shopDue = Math.max(0, Number(exchange.shopDue) || 0);
    const isSettled = exchange.isSettled ?? totalDue <= 0;

    const exchangeValue = Number(exchange.exchangeValue) || 0;
    const repairCost = Number(exchange.repairCost) || 0;
    const totalInvestment = Number(exchange.totalInvestment) || exchangeValue + repairCost;
    const targetResalePrice = Number(exchange.targetResalePrice) || 0;
    const hasResalePrice = targetResalePrice > 0 && exchange.isResalePriceSet !== false;
    const expectedProfit = hasResalePrice ? targetResalePrice - totalInvestment : 0;

    const storeFinalPrice = Number(exchange.storeFinalPrice ?? exchange.targetProduct?.finalPrice) || 0;
    const storeMrp = Number(exchange.targetProduct?.mrp) || storeFinalPrice;
    const storeDiscountAmt = Number(exchange.targetProduct?.discountAmount) || Math.max(0, storeMrp - storeFinalPrice);

    const deviceMeta = getDeviceStatusMeta(exchange.deviceStatus);
    const canActivateRepair =
        Boolean(exchange.productId) &&
        exchange.deviceStatus !== "sold" &&
        exchange.deviceStatus !== "removed" &&
        (exchange.deviceStatus === "pending_repair" || !hasResalePrice);

    const customerName = exchange.customerName || exchange.customer?.name || "Walk-In Customer";
    const customerPhone = exchange.customer?.phone || exchange.sellerNumber || "";
    const customerNid = exchange.customer?.nid || exchange.sellerNid || "";
    const customerAddress = exchange.customer?.address || exchange.sellerAddress || "";

    const targetImeiText = formatImeiPair(exchange.targetProduct?.selectedImei) ||
        (Array.isArray(exchange.targetProduct?.imeis)
            ? exchange.targetProduct.imeis.map(formatImeiPair).filter(Boolean).join(", ")
            : "");

    // Collect device photos from phonePhotos, inboundProduct.images, or images arrays
    const rawPhotos = Array.isArray(exchange.phonePhotos) && exchange.phonePhotos.length > 0
        ? exchange.phonePhotos
        : Array.isArray(exchange.inboundProduct?.images) && exchange.inboundProduct.images.length > 0
            ? exchange.inboundProduct.images
            : Array.isArray(exchange.images)
                ? exchange.images
                : [];
    const photos = rawPhotos
        .map((p, idx) => {
            if (typeof p === "string") return { url: p, label: `Photo ${idx + 1}` };
            if (p?.url) return { url: p.url, label: p.label || p.fileName || `Photo ${idx + 1}` };
            return null;
        })
        .filter(Boolean);

    const transactions = Array.isArray(exchange.transactions) ? exchange.transactions : [];
    const totalTransacted = roundMoney(
        transactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0)
    );
    const dealTotal = roundMoney(totalTransacted + totalDue);
    const settlementTransactions = transactions.filter(isDueSettlementTransaction);
    const settledDueTotal = roundMoney(
        settlementTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0)
    );
    const initialPaidTotal = roundMoney(Math.max(0, totalTransacted - settledDueTotal));
    const firstDueAmount = roundMoney(Math.max(0, totalDue + settledDueTotal));

    const { items: transactionsWithDue } = transactions.reduce(
        (acc, tx) => {
            const amount = Number(tx.amount) || 0;
            const isSettlement = isDueSettlementTransaction(tx);
            const hasExplicitRemaining =
                tx?.remainingDue !== null &&
                tx?.remainingDue !== undefined &&
                tx?.remainingDue !== "" &&
                Number.isFinite(Number(tx.remainingDue));
            const dueAfter = hasExplicitRemaining
                ? roundMoney(Math.max(0, Number(tx.remainingDue)))
                : roundMoney(Math.max(0, acc.runningDue - amount));

            return {
                runningDue: dueAfter,
                items: [...acc.items, { ...tx, amount, isSettlement, dueAfter }]
            };
        },
        { runningDue: dealTotal, items: [] }
    );

    const dealTotalLabel =
        exchange.optionId === 2
            ? "Store Device Payable"
            : exchange.optionId === 3 || exchange.optionId === 4
                ? "Exchange Payable"
                : "Exchange Value";
    const initialPaidLabel =
        exchange.optionId === 4
            ? "Initial Payout"
            : exchange.optionId === 2
                ? "Exchange Credit & Initial Pay-In"
                : exchange.optionId === 3
                    ? "Exchange Credit & Initial Payout"
                    : "Exchange";
    const duePartyLabel =
        totalDue > 0
            ? customerDue > 0
                ? "Customer owes shop"
                : "Shop owes customer"
            : "Fully settled";

    const canQuickActivateInactive =
        Boolean(exchange.productId) &&
        (exchange.deviceStatus === "inactive" || exchange.deviceStatus === "deactive") &&
        hasResalePrice;

    const handleActivateDevice = async () => {
        if (!exchange?._id) return;
        const toastId = toast.loading("Activating device...");
        try {
            const { data } = await axiosInstance.patch(`/exchanges/${exchange._id}`, {
                deviceStatus: "active",
                isPendingRepair: false
            });
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to activate device");
            }
            toast.success("Device activated successfully", { id: toastId });
            await refreshAll();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to activate device", {
                id: toastId
            });
        }
    };

    const linkedSale = exchange.sale || exchange.linkedSale || null;
    const linkedProduct = exchange.product || exchange.linkedProduct || null;

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-8 min-h-screen">
            {/* Top Navigation & Actions */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Link href="/all-exchange" className="hover:text-teal-800 font-semibold inline-flex items-center gap-1 transition-colors">
                        <ArrowLeft size={14} /> All Exchanges
                    </Link>
                    <span>/</span>
                    <span className="font-mono text-slate-800 font-bold">{exchangeCode}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!isSettled && (
                        <button type="button" onClick={() => setIsSettleOpen(true)} className="btn btn-sm bg-rose-600 hover:bg-rose-700 text-white border-none gap-1.5 rounded-lg cursor-pointer">
                            <DollarSign size={14} /> Settle Due ({formatCurrency(totalDue)})
                        </button>
                    )}

                    {canActivateRepair && (
                        <button type="button" onClick={() => setIsCompleteRepairOpen(true)} className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none gap-1.5 rounded-lg cursor-pointer">
                            <Wrench size={14} /> Complete Repair &amp; Activate
                        </button>
                    )}

                    {canQuickActivateInactive && (
                        <button type="button" onClick={handleActivateDevice} className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none gap-1.5 rounded-lg cursor-pointer">
                            <CheckCircle2 size={14} /> Activate Device
                        </button>
                    )}

                    <button type="button" onClick={() => setIsEditOpen(true)} className="btn btn-sm bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 gap-1.5 rounded-xl cursor-pointer">
                        <Edit size={14} /> Edit
                    </button>

                    <button type="button" disabled title="Print is currently disabled" className="btn btn-sm bg-blue-600 text-white border-none gap-1.5 rounded-xl shadow-xs opacity-50 cursor-not-allowed">
                        <Printer size={14} /> Print
                    </button>

                    <button type="button" onClick={handleDelete} className="btn btn-sm bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 gap-1.5 rounded-xl cursor-pointer">
                        <Trash2 size={14} /> Delete
                    </button>
                </div>
            </div>

            {/* Main Sheet */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-8 print:border-none print:shadow-none print:p-0">
                {/* Document Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-800 dark:ring-1 dark:ring-slate-700 text-white flex items-center justify-center rounded-lg shrink-0">
                            <ArrowRightLeft size={22} />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
                                Mr. Tech World
                            </h1>
                            <p className="text-xs text-slate-500">Device Exchange &amp; Buyback Record</p>
                        </div>
                    </div>

                    <div className="sm:text-right space-y-1.5">
                        <div className="flex flex-wrap sm:justify-end items-center gap-2">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${getOptionBadgeClass(exchange.optionId)}`}>
                                {exchange.optionType || "Exchange"}
                            </span>
                            {isSettled ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 size={12} /> Settled
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    <AlertCircle size={12} /> Due: {formatCurrency(totalDue)}
                                </span>
                            )}
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${deviceMeta.cls}`}>
                                {deviceMeta.label}
                            </span>
                        </div>
                        <div className="font-mono text-lg sm:text-xl font-bold text-slate-900">
                            {exchangeCode}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center sm:justify-end gap-1.5">
                            <Clock size={13} className="text-slate-400" />
                            <span>{formatDateTime(exchange.purchaseDate || exchange.createdAt)}</span>
                        </div>
                    </div>
                </div>

                {/* Financial Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-xs font-medium text-slate-500 block">
                            Exchange Valuation
                        </span>
                        <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1 block">
                            {formatCurrency(exchangeValue)}
                        </span>
                        <span className="text-xs text-slate-500">Inbound device credit</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-xs font-medium text-slate-500 block">
                            Store Device Price
                        </span>
                        <span className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-1 block">
                            {exchange.hasStoreDevice ? formatCurrency(storeFinalPrice) : "—"}
                        </span>
                        <span className="text-xs text-slate-500">
                            {exchange.hasStoreDevice
                                ? storeDiscountAmt > 0
                                    ? `MRP ${formatCurrency(storeMrp)} (-${formatCurrency(storeDiscountAmt)})`
                                    : "Outbound device"
                                : "Direct Buyback"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-xs font-medium text-slate-500 block">
                            Cash Settlement
                        </span>
                        {exchange.optionId === 2 ? (
                            <>
                                <span className="text-xl font-semibold font-mono tabular-nums text-emerald-600 mt-1 block">
                                    +{formatCurrency(exchange.customerPaidAmount)}
                                </span>
                                <span className="text-xs text-slate-500">
                                    Customer paid ({exchange.cashPaymentMethod || exchange.paymentMethod || "Cash"})
                                </span>
                            </>
                        ) : exchange.optionId === 3 || exchange.optionId === 4 ? (
                            <>
                                <span className="text-xl font-semibold font-mono tabular-nums text-rose-600 mt-1 block">
                                    -{formatCurrency(exchange.shopPayoutAmount)}
                                </span>
                                <span className="text-xs text-slate-500">
                                    Shop paid ({exchange.cashPaymentMethod || exchange.paymentMethod || "Cash"})
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-1 block">
                                    ৳0
                                </span>
                                <span className="text-xs text-slate-500">Even 1:1 Swap</span>
                            </>
                        )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-xs font-medium text-slate-500 block">
                            Due Balance
                        </span>
                        <span className={`text-xl font-semibold font-mono tabular-nums mt-1 block ${totalDue > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                            {totalDue > 0 ? formatCurrency(totalDue) : "Settled"}
                        </span>
                        <span className="text-xs text-slate-500">
                            {totalDue > 0
                                ? customerDue > 0
                                    ? `Customer owes ${formatCurrency(customerDue)}`
                                    : `Shop owes ${formatCurrency(shopDue || totalDue)}`
                                : "No remaining balance"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 lg:col-span-1">
                        <span className="text-xs font-medium text-slate-500 block">
                            Resale Economics
                        </span>
                        <span className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-1 block">
                            {hasResalePrice ? formatCurrency(targetResalePrice) : "Not Set"}
                        </span>
                        <span className="text-xs text-slate-500 block">
                            Inv: {formatCurrency(totalInvestment)}
                            {hasResalePrice && (
                                <span className={`ml-1.5 font-semibold ${expectedProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                    ({expectedProfit >= 0 ? "+" : ""}
                                    {formatCurrency(expectedProfit)})
                                </span>
                            )}
                        </span>
                    </div>
                </div>

                {/* Customer KYC + Reference Links */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                            <User size={14} className="text-slate-500" />
                            <span>Customer / Seller KYC</span>
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="flex items-start gap-2">
                                <User size={14} className="text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                                        Full Name
                                    </span>
                                    <span className="font-semibold text-slate-900 text-sm">{customerName}</span>
                                </div>
                            </div>
                            <div className="flex items-start gap-2">
                                <Phone size={14} className="text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                                        Phone Number
                                    </span>
                                    <span className="font-mono font-semibold text-slate-800">
                                        {customerPhone || "—"}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-2">
                                <CreditCard size={14} className="text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                                        NID / ID Number
                                    </span>
                                    <span className="font-mono font-medium text-slate-800">
                                        {customerNid || "—"}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-start gap-2">
                                <MapPin size={14} className="text-slate-400 mt-0.5 shrink-0" />
                                <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                                        Address
                                    </span>
                                    <span className="font-medium text-slate-800">
                                        {customerAddress || "—"}
                                    </span>
                                </div>
                            </div>
                        </div>
                        {(exchange.notes || exchange.note) && (
                            <div className="pt-2 border-t border-slate-100 text-xs">
                                <span className="text-xs font-medium text-slate-500 block mb-0.5">
                                    Notes
                                </span>
                                <p className="text-slate-700">{exchange.notes || exchange.note}</p>
                            </div>
                        )}
                    </div>

                    {/* Linked Records & Payment Meta */}
                    <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                            <FileText size={14} className="text-teal-800" />
                            <span>Linked Records</span>
                        </h2>
                        <div className="space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Payment Method</span>
                                <span className="font-semibold text-slate-800">
                                    {exchange.cashPaymentMethod || exchange.paymentMethod || "Exchange"}
                                </span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Payment Status</span>
                                <span className="font-semibold capitalize text-slate-800">
                                    {exchange.paymentStatus || (isSettled ? "paid" : "due")}
                                </span>
                            </div>

                            {exchange.productId && (
                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <span className="text-slate-500 flex items-center gap-1">
                                        <Package size={13} className="text-slate-400" /> Inbound Stock
                                    </span>
                                    <Link href={`/product/${exchange.productId}`} className="font-semibold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1 print:hidden">
                                        <span>View Product</span>
                                        <ExternalLink size={12} />
                                    </Link>
                                </div>
                            )}

                            {(exchange.saleId || linkedSale?._id) && (
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-500 flex items-center gap-1">
                                        <FileText size={13} className="text-slate-400" /> Outbound Sale
                                    </span>
                                    <Link href={`/sales-report/${exchange.saleId || linkedSale?._id}`} className="font-mono font-semibold text-teal-800 hover:text-teal-900 inline-flex items-center gap-1">
                                        <span>{exchange.saleInvoiceNo || linkedSale?.invoiceNo || "View Sale"}</span>
                                        <ExternalLink size={12} className="print:hidden" />
                                    </Link>
                                </div>
                            )}

                            {linkedProduct?.stock !== undefined && (
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-500">Current Inventory Qty</span>
                                    <span className="font-mono font-bold text-slate-800">
                                        {linkedProduct.stock}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Devices Side-by-Side: Inbound Exchange vs Outbound Store Device */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Inbound Exchange Device */}
                    <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                                <Smartphone size={14} className="text-teal-800" />
                                <span>Inbound Exchange Device (Customer → Shop)</span>
                            </h2>
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${getGradeBadgeClass(exchange.physicalGrade)}`}>
                                {exchange.physicalGrade || "good"}
                            </span>
                        </div>

                        <div className="flex items-start gap-3.5">
                            {exchange.productThumbnail || photos[0]?.url ? (
                                <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={customizeImageWidth(exchange.productThumbnail || photos[0]?.url, 128)} alt={exchange.productName || "Inbound Device"} className="w-full h-full object-cover" />
                                </div>
                            ) : (
                                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                    <Smartphone size={26} />
                                </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="font-medium text-slate-900 text-base leading-snug">
                                    {exchange.productName || "Used Device"}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    {exchange.productBrand && <span>Brand: {exchange.productBrand}</span>}
                                    {exchange.productModel && <span>Model: {exchange.productModel}</span>}
                                    {exchange.inboundVariantTitle && (
                                        <span className="badge badge-xs bg-slate-100 border-slate-200 text-slate-700">
                                            {exchange.inboundVariantTitle}
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                                    {exchange.batteryHealth !== null &&
                                        exchange.batteryHealth !== undefined &&
                                        exchange.batteryHealth !== "" && (
                                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                                <BatteryCharging size={14} className="text-emerald-600" />
                                                Battery: {exchange.batteryHealth}%
                                            </span>
                                        )}
                                    {exchange.usedTime && (
                                        <span className="text-slate-600">Used: {exchange.usedTime} M</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* IMEI / Serial */}
                        {(exchange.inboundImei1 || exchange.inboundImei2) && (
                            <div className="bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
                                {exchange.inboundImei1 && (
                                    <span className="font-mono text-slate-700">
                                        <span className="text-slate-400 font-sans font-semibold mr-1">IMEI 1:</span>
                                        {exchange.inboundImei1}
                                    </span>
                                )}
                                {exchange.inboundImei2 && (
                                    <span className="font-mono text-slate-700">
                                        <span className="text-slate-400 font-sans font-semibold mr-1">IMEI 2:</span>
                                        {exchange.inboundImei2}
                                    </span>
                                )}
                            </div>
                        )}

                        {/* Accessories */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-slate-500 font-medium mr-1">Accessories:</span>
                            {[
                                { key: "box", label: "Original Box" },
                                { key: "charger", label: "Charger" },
                                { key: "memo", label: "Original Memo" }
                            ].map((acc) => {
                                const present = Boolean(exchange.accessories?.[acc.key]);
                                return (
                                    <span key={acc.key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium ${present ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-400 border-slate-200"}`}>
                                        {present ? <Check size={11} /> : <X size={11} />}
                                        {acc.label}
                                    </span>
                                );
                            })}
                        </div>

                        {/* Condition, Repair & Pricing */}
                        <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                            <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-2.5">
                                <div>
                                    <span className="text-xs font-medium text-slate-500 block">
                                        Repair Cost
                                    </span>
                                    <span className="font-mono font-bold text-slate-800">
                                        {formatCurrency(repairCost)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-xs font-medium text-slate-500 block">
                                        Investment
                                    </span>
                                    <span className="font-mono font-bold text-teal-800">
                                        {formatCurrency(totalInvestment)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-xs font-medium text-slate-500 block">
                                        Resale Price
                                    </span>
                                    <span className="font-mono font-bold text-emerald-700">
                                        {hasResalePrice ? formatCurrency(targetResalePrice) : "Not Set"}
                                    </span>
                                </div>
                            </div>

                            {exchange.hasDeviceIssues && (
                                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                                    <ShieldAlert size={14} className="text-rose-600 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="font-bold block">Reported Device Issues</span>
                                        <span>{exchange.deviceIssuesDetails || "Issues marked without details."}</span>
                                    </div>
                                </div>
                            )}

                            {exchange.hasRepairHistory && (
                                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                                    <Wrench size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="font-bold block">Past Repair History</span>
                                        <span>{exchange.repairHistoryDetails || "Prior repair history noted."}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Outbound Store Device */}
                    <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                                <Tag size={14} className="text-emerald-600" />
                                <span>Outbound Store Device (Shop → Customer)</span>
                            </h2>
                            {exchange.saleInvoiceNo && (
                                <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                                    {exchange.saleInvoiceNo}
                                </span>
                            )}
                        </div>

                        {exchange.hasStoreDevice && exchange.targetProduct ? (
                            <div className="space-y-4">
                                <div className="flex items-start gap-3.5">
                                    {exchange.targetProduct.image ? (
                                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={customizeImageWidth(exchange.targetProduct.image, 128)} alt={exchange.targetProduct.name || "Store Device"} className="w-full h-full object-cover" />
                                        </div>
                                    ) : (
                                        <div className="w-16 h-16 rounded-xl border border-slate-200 bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">
                                            <Smartphone size={26} />
                                        </div>
                                    )}

                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="font-medium text-slate-900 text-base leading-snug">
                                            {exchange.targetProduct.name || "Store Device"}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                            {exchange.targetProduct.brand && (
                                                <span>Brand: {exchange.targetProduct.brand}</span>
                                            )}
                                            {exchange.targetProduct.model && (
                                                <span>Model: {exchange.targetProduct.model}</span>
                                            )}
                                            {exchange.targetProduct.variantTitle && (
                                                <span className="badge badge-xs bg-teal-50 border-teal-200 text-teal-800">
                                                    {exchange.targetProduct.variantTitle}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {(targetImeiText || exchange.targetProduct.barcode) && (
                                    <div className="bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
                                        {targetImeiText && (
                                            <span className="font-mono text-slate-700">
                                                <span className="text-slate-400 font-sans font-semibold mr-1">
                                                    IMEI:
                                                </span>
                                                {targetImeiText}
                                            </span>
                                        )}
                                        {exchange.targetProduct.barcode && (
                                            <span className="font-mono text-slate-700 inline-flex items-center gap-1">
                                                <Barcode size={12} className="text-slate-400" />
                                                {exchange.targetProduct.barcode}
                                            </span>
                                        )}
                                    </div>
                                )}

                                <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-3 text-xs">
                                    <div>
                                        <span className="text-xs font-medium text-slate-500 block">
                                            Device MRP
                                        </span>
                                        <span className="font-mono font-bold text-slate-800">
                                            {formatCurrency(storeMrp)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs font-medium text-slate-500 block">
                                            Discount
                                        </span>
                                        <span className="font-mono font-bold text-rose-600">
                                            -{formatCurrency(storeDiscountAmt)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs font-medium text-slate-500 block">
                                            Final Price
                                        </span>
                                        <span className="font-mono font-bold text-teal-800">
                                            {formatCurrency(storeFinalPrice)}
                                        </span>
                                    </div>
                                </div>

                                {exchange.targetProduct.productId && (
                                    <div className="pt-1 print:hidden">
                                        <Link href={`/product/${exchange.targetProduct.productId}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-900">
                                            <Package size={13} />
                                            <span>View Store Product in Catalog</span>
                                            <ExternalLink size={12} />
                                        </Link>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="h-40 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-4">
                                <DollarSign size={24} className="text-amber-500 mb-1.5" />
                                <p className="text-sm font-semibold text-slate-700">Direct Buyback Transaction</p>
                                <p className="text-xs text-slate-500 mt-0.5 max-w-xs">
                                    No outbound store device was issued in this transaction. The shop purchased the
                                    customer&apos;s device directly.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Device Photos Gallery (if present) */}
                {photos.length > 0 && (
                    <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                            <ImageIcon size={14} className="text-teal-800" />
                            <span>Exchange Device Photos ({photos.length})</span>
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                            {photos.map((photo, idx) => (
                                <button key={idx} type="button" onClick={() => setPreviewPhoto(photo)} className="group text-left rounded-xl border border-slate-200 overflow-hidden bg-slate-50 hover:border-teal-700 transition-colors cursor-pointer">
                                    <div className="aspect-square overflow-hidden bg-slate-100">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={customizeImageWidth(photo.url, 400)} alt={photo.label} className="w-full h-full object-cover transition-opacity duration-150" />
                                    </div>
                                    <div className="px-2 py-1.5 text-xs font-medium text-slate-600 truncate">
                                        {photo.label}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Linked Financial Transactions & Due Calculation */}
                {settlementTransactions.length > 0 && (
                    <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                                <CreditCard size={14} className="text-emerald-600" />
                                <span>Installment History ({transactions.length})</span>
                            </h2>
                            {totalDue === 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 size={12} /> Settled
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    <AlertCircle size={12} /> Current Due: {formatCurrency(totalDue)}
                                </span>
                            )}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="table table-xs w-full">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-600">
                                        <th>Date</th>
                                        <th>Type / Description</th>
                                        <th>Method</th>
                                        <th className="text-right">Amount</th>
                                        <th className="text-right">Due After</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactionsWithDue.map((tx, idx) => (
                                        <tr key={tx._id || tx.paymentId || idx} className="border-b border-slate-100">
                                            <td className="text-slate-500 whitespace-nowrap">
                                                {formatDateTime(tx.createdAt || tx.date)}
                                            </td>
                                            <td className="font-medium text-slate-800">
                                                <span>{tx.description || tx.title || tx.type || "Transaction"}</span>
                                                {tx.isSettlement && (
                                                    <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-teal-50 text-teal-800 border-teal-200">
                                                        Due Settlement
                                                    </span>
                                                )}
                                            </td>
                                            <td className="text-slate-600">
                                                {tx.paymentMethod || tx.method || "—"}
                                            </td>
                                            <td className="text-right font-mono tabular-nums font-bold text-slate-900">
                                                {formatCurrency(tx.amount)}
                                            </td>
                                            <td className={`text-right font-mono tabular-nums font-semibold ${tx.dueAfter > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                                {tx.dueAfter > 0 ? formatCurrency(tx.dueAfter) : "৳0 (Settled)"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Due Calculation Summary */}
                        <div className="border-t border-slate-200 pt-4 flex flex-col lg:flex-row justify-between items-stretch lg:items-end gap-4">
                            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex-1 space-y-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                                    Due Calculation
                                </span>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                    <div>
                                        <span className="text-[11px] text-slate-500 block">First Due</span>
                                        <span className={`text-base font-bold font-mono tabular-nums ${firstDueAmount > 0 ? "text-amber-700" : "text-slate-800"}`}>
                                            {formatCurrency(firstDueAmount)}
                                        </span>
                                    </div>
                                    <span className="text-slate-400 font-bold text-base">−</span>
                                    <div>
                                        <span className="text-[11px] text-slate-500 block">Due Settled</span>
                                        <span className="text-base font-bold font-mono tabular-nums text-emerald-700">
                                            {formatCurrency(settledDueTotal)}
                                        </span>
                                    </div>
                                    <span className="text-slate-400 font-bold text-base">=</span>
                                    <div>
                                        <span className="text-[11px] text-slate-500 block">Current Due</span>
                                        <span className={`text-base font-bold font-mono tabular-nums ${totalDue > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                            {totalDue > 0 ? formatCurrency(totalDue) : "৳0"}
                                        </span>
                                    </div>
                                </div>
                                <p className="text-xs text-slate-500">
                                    {duePartyLabel}
                                    {settlementTransactions.length > 0 && (
                                        <span>
                                            {" · "}
                                            {settlementTransactions.length} {settlementTransactions.length === 1 ? "settlement" : "settlements"} recorded
                                        </span>
                                    )}
                                </p>
                            </div>

                            <div className="w-full lg:w-96 bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 space-y-2 text-xs">
                                <div className="flex items-center justify-between text-slate-600">
                                    <span>{dealTotalLabel}</span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                                        {formatCurrency(dealTotal)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-slate-600">
                                    <span>− {initialPaidLabel}</span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                                        -{formatCurrency(initialPaidTotal)}
                                    </span>
                                </div>
                                <div className="border-t border-slate-200 pt-2 flex items-center justify-between font-semibold">
                                    <span className="text-slate-700">First Due Amount</span>
                                    <span className={`font-mono tabular-nums ${firstDueAmount > 0 ? "text-amber-700" : "text-slate-800"}`}>
                                        {formatCurrency(firstDueAmount)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-emerald-700">
                                    <span>
                                        − Due Settled
                                        {settlementTransactions.length > 0 && (
                                            <span className="text-slate-500 ml-1">
                                                ({settlementTransactions.length} {settlementTransactions.length === 1 ? "payment" : "payments"})
                                            </span>
                                        )}
                                    </span>
                                    <span className="font-mono tabular-nums font-semibold">
                                        -{formatCurrency(settledDueTotal)}
                                    </span>
                                </div>
                                <div className="border-t border-slate-300 pt-2 flex items-center justify-between text-sm font-bold">
                                    <span className="text-slate-900">Current Due Amount</span>
                                    <span className={`font-mono tabular-nums ${totalDue > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                        {totalDue > 0 ? formatCurrency(totalDue) : "৳0 (Settled)"}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Image Preview Lightbox */}
            {previewPhoto && (
                <dialog className="modal modal-open z-50">
                    <div className="modal-box max-w-2xl bg-white p-4 rounded-2xl">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-semibold text-slate-800">{previewPhoto.label}</span>
                            <button type="button" onClick={() => setPreviewPhoto(null)} className="btn btn-sm btn-circle btn-ghost cursor-pointer">
                                <X size={18} />
                            </button>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewPhoto.url} alt={previewPhoto.label} className="w-full max-h-[75vh] object-contain rounded-xl bg-slate-100" />
                    </div>
                    <div className="modal-backdrop bg-slate-900/60" onClick={() => setPreviewPhoto(null)} />
                </dialog>
            )}

            {/* Modals */}
            <EditExchangeModal key={isEditOpen ? `edit-${exchange._id}` : "edit-closed"} exchange={isEditOpen ? exchange : null} isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} onUpdated={refreshAll} />

            <SettleDueModal key={isSettleOpen ? `settle-${exchange._id}` : "settle-closed"} exchange={isSettleOpen ? exchange : null} isOpen={isSettleOpen} onClose={() => setIsSettleOpen(false)} onSettled={refreshAll} />

            <CompleteRepairModal key={isCompleteRepairOpen ? `repair-${exchange._id}` : "repair-closed"} exchange={isCompleteRepairOpen ? exchange : null} isOpen={isCompleteRepairOpen} onClose={() => setIsCompleteRepairOpen(false)} onCompleted={refreshAll} />
        </div>
    );    
}
