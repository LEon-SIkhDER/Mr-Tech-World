"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import { format } from "date-fns";
import toast from "react-hot-toast";
import showSwal from "@/utils/showSwal";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRightLeft,
    Barcode,
    Boxes,
    Building2,
    Calendar,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    DollarSign,
    Edit,
    ExternalLink,
    FileText,
    Hash,
    Layers,
    Mail,
    MapPin,
    Package,
    Phone,
    Printer,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    ShieldCheck,
    ShoppingCart,
    SlidersHorizontal,
    Smartphone,
    Tag,
    Trash2,
    TrendingUp,
    Truck,
    User,
    Wallet,
    X,
} from "lucide-react";
import customizeImageWidth from "@/app/lib/customizeImageWidth";
import EditPurchaseModal from "../EditPurchaseModal";
import ReturnToSupplierModal from "../ReturnToSupplierModal";
import PaySupplierDueModal from "@/Components/Modals/PaySupplierDueModal";
import SendToSupplierModal from "@/Components/Modals/SendToSupplierModal";
import SettleSupplierReturnModal from "@/Components/Modals/SettleSupplierReturnModal";
import ReturnStatusBadge from "@/Components/Returns/ReturnStatusBadge";
import InfoTooltip, { TooltipWrapper } from "@/Components/InfoTooltip";

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `৳${num.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDate = (dateStr, pattern = "dd MMM yyyy") => {
    if (!dateStr) return "—";
    try {
        const dt = new Date(dateStr);
        if (Number.isNaN(dt.getTime())) return String(dateStr);
        return format(dt, pattern);
    } catch {
        return String(dateStr);
    }
};

const normalizeImeiList = (list) =>
    (Array.isArray(list) ? list : [])
        .map((item) => {
            if (typeof item === "string") {
                const trimmed = item.trim();
                return trimmed ? { imei1: trimmed, imei2: "" } : null;
            }
            if (item && typeof item === "object") {
                const im1 = String(item.imei1 || item.imei || "").trim();
                const im2 = String(item.imei2 || "").trim();
                return im1 ? { imei1: im1, imei2: im2 } : null;
            }
            return null;
        })
        .filter(Boolean);

const findProductVariantForPurchase = (productVariants, targetVar, isSimple) => {
    if (!Array.isArray(productVariants) || productVariants.length === 0) return null;
    if (isSimple && productVariants.length === 1) return productVariants[0];

    const tVarId = String(targetVar?.variantId || "").trim();
    const tTitle = String(targetVar?.title || "").trim().toLowerCase();
    const tBarcode = String(targetVar?.barcode || "").trim().toLowerCase();

    return (
        productVariants.find((v) => {
            const vId = String(v?.variantId || "").trim();
            if (tVarId && vId && tVarId === vId) return true;
            const vTitle = String(v?.title || "").trim().toLowerCase();
            const vBar = String(v?.barcode || "").trim().toLowerCase();
            if (tTitle && vTitle && tTitle === vTitle) return true;
            if (tBarcode && vBar && tBarcode === vBar) return true;
            return false;
        }) || null
    );
};

const findMatchingBatchInVariant = (batches, purchase, oldVar) => {
    if (!Array.isArray(batches) || batches.length === 0) return null;
    if (oldVar?.batchId) {
        const byId = batches.find((b) => b.batchId === oldVar.batchId);
        if (byId) return byId;
    }

    const oldInvoice = String(purchase?.invoiceNo || "").trim().toLowerCase();
    const oldSupId = purchase?.supplierId ? String(purchase.supplierId) : "";
    const oldSupName = String(
        (typeof purchase?.supplierName === "string" ? purchase.supplierName : "") ||
            purchase?.supplier?.name ||
            ""
    )
        .trim()
        .toLowerCase();
    const oldPrice = Number(oldVar?.purchasePrice) || 0;
    const oldQty = Number(oldVar?.quantity) || 0;
    const oldImeiSet = new Set(
        normalizeImeiList(oldVar?.imeis).map((x) => x.imei1.toLowerCase())
    );

    if (oldImeiSet.size > 0) {
        const byImei = batches.find((b) =>
            normalizeImeiList(b.imeis).some((x) => oldImeiSet.has(x.imei1.toLowerCase()))
        );
        if (byImei) return byImei;
    }

    const exact = batches.find((b) => {
        const bInv = String(b.invoiceNo || "").trim().toLowerCase();
        const bSupId = b.supplierId ? String(b.supplierId) : "";
        const bSupName = String(b.supplierName || "").trim().toLowerCase();
        const invMatch = oldInvoice ? bInv === oldInvoice : bInv === "";
        const supMatch =
            (oldSupId && bSupId === oldSupId) ||
            (oldSupName && bSupName === oldSupName) ||
            (!oldSupId && !oldSupName);
        return (
            invMatch &&
            supMatch &&
            Number(b.purchasePrice) === oldPrice &&
            Number(b.receivedQuantity) === oldQty
        );
    });
    if (exact) return exact;

    if (oldInvoice) {
        const byInv = batches.find(
            (b) => String(b.invoiceNo || "").trim().toLowerCase() === oldInvoice
        );
        if (byInv) return byInv;
    }

    return (
        batches.find((b) => {
            const bSupId = b.supplierId ? String(b.supplierId) : "";
            const bSupName = String(b.supplierName || "").trim().toLowerCase();
            const supMatch =
                (oldSupId && bSupId === oldSupId) ||
                (oldSupName && bSupName === oldSupName);
            return (
                supMatch &&
                Number(b.purchasePrice) === oldPrice &&
                Number(b.receivedQuantity) === oldQty
            );
        }) || null
    );
};

const getSafeSupplier = (purchase) => {
    const info = purchase?.supplierInfo && typeof purchase.supplierInfo === "object"
        ? purchase.supplierInfo
        : {};
    const snap = purchase?.supplier && typeof purchase.supplier === "object"
        ? purchase.supplier
        : {};
    const rawName =
        info.name ||
        snap.name ||
        (typeof purchase?.supplierName === "string" ? purchase.supplierName : "") ||
        (typeof purchase?.supplier === "string" ? purchase.supplier : "") ||
        "Unknown Supplier";

    return {
        name: rawName,
        type: snap.type || (purchase?.isExchange ? "customer" : "vendor"),
        phone: info.phone || snap.phone || "",
        email: info.email || snap.email || "",
        contactPerson: info.contactPerson || snap.contactPerson || "",
        address: info.address || snap.address || "",
        nid: info.nid || snap.nid || "",
    };
};

const getPaymentStatusMeta = (status, dueAmount) => {
    const normalized = String(status || "").toLowerCase();
    const numericDue = Number(dueAmount) || 0;
    if (normalized === "paid" || numericDue <= 0) {
        return {
            label: "Paid in Full",
            cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
            Icon: CheckCircle2,
        };
    }
    if (normalized === "partial") {
        return {
            label: "Partial Due",
            cls: "bg-amber-50 text-amber-800 border-amber-200",
            Icon: Clock,
        };
    }
    return {
        label: "Unpaid Due",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
        Icon: AlertCircle,
    };
};

const getConditionMeta = (condition) => {
    const normalized = String(condition || "new").toLowerCase();
    if (normalized === "refurbished") {
        return {
            label: "Refurbished",
            cls: "bg-sky-50 text-sky-700 border-sky-200",
        };
    }
    if (normalized === "used") {
        return {
            label: "Used / Pre-Owned",
            cls: "bg-amber-50 text-amber-800 border-amber-200",
        };
    }
    return {
        label: "Brand New",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
};

const getProductStatusMeta = (status) => {
    const normalized = String(status || "").toLowerCase();
    if (normalized === "active") {
        return {
            label: "Active",
            cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
    }
    if (normalized === "pending_repair") {
        return {
            label: "Pending Repair",
            cls: "bg-amber-50 text-amber-800 border-amber-200",
        };
    }
    if (normalized === "sold") {
        return {
            label: "Sold Out",
            cls: "bg-sky-50 text-sky-700 border-sky-200",
        };
    }
    if (normalized === "inactive" || normalized === "deactive") {
        return {
            label: "Inactive",
            cls: "bg-slate-100 text-slate-700 border-slate-200",
        };
    }
    return {
        label: status || "Unknown",
        cls: "bg-slate-100 text-slate-700 border-slate-200",
    };
};

const getImeiStatusBadge = (status) => {
    switch (status) {
        case "in_stock":
            return {
                label: "In Stock",
                cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
            };
        case "sold":
            return {
                label: "Sold",
                cls: "bg-sky-50 text-sky-700 border-sky-200",
            };
        case "returned":
            return {
                label: "Returned",
                cls: "bg-rose-50 text-rose-700 border-rose-200",
            };
        default:
            return {
                label: "Recorded",
                cls: "bg-slate-100 text-slate-700 border-slate-200",
            };
    }
};

export default function PurchaseDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();

    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isPayDueOpen, setIsPayDueOpen] = useState(false);
    const [isReturnOpen, setIsReturnOpen] = useState(false);
    const [sendSupplierTarget, setSendSupplierTarget] = useState(null);
    const [settleSupplierTarget, setSettleSupplierTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [variantSearch, setVariantSearch] = useState("");
    const [imeiSearch, setImeiSearch] = useState("");
    const [imeiStatusFilter, setImeiStatusFilter] = useState("all");
    const [copiedKey, setCopiedKey] = useState(null);
    const copyTimeoutRef = useRef(null);

    useEffect(() => {
        return () => {
            if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
        };
    }, []);

    const {
        data: purchase,
        isLoading,
        isError,
        error,
        isFetching,
        refetch,
    } = useQuery({
        queryKey: ["purchase-details", id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/purchases/${id}`);
            return data;
        },
        enabled: Boolean(id),
    });

    const handleCopy = async (text, key, label = "Value") => {
        if (!text) return;
        try {
            await navigator.clipboard.writeText(String(text));
            setCopiedKey(key);
            if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
            copyTimeoutRef.current = setTimeout(() => setCopiedKey(null), 1800);
            toast.success(`${label} copied`);
        } catch {
            toast.error("Failed to copy to clipboard");
        }
    };

    const invalidatePurchaseQueries = () => {
        queryClient.invalidateQueries({ queryKey: ["purchase-details", id] });
        queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
        queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] });
        queryClient.invalidateQueries({ queryKey: ["returns-list"] });
        queryClient.invalidateQueries({ queryKey: ["pending-send-returns"] });
        queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] });
        queryClient.invalidateQueries({ queryKey: ["products"] });
        queryClient.invalidateQueries({ queryKey: ["product-details"] });
        queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
        queryClient.invalidateQueries({ queryKey: ["suppliers"] });
        queryClient.invalidateQueries({ queryKey: ["supplier-details"] });
        queryClient.invalidateQueries({ queryKey: ["supplier-payments"] });
        queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["sales-report"] });
    };

    const handleDelete = async () => {
        if (!purchase?._id || isDeleting) return;
        const label = purchase.invoiceNo
            ? `Invoice #${purchase.invoiceNo}`
            : purchase.productName || "this purchase";

        const result = await showSwal({
            title: "Delete Purchase Record?",
            text: `Are you sure you want to delete ${label}? This will remove the purchase transaction record.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Yes, delete it",
            scrollbarPadding: false,
            heightAuto: false,
        });

        if (!result.isConfirmed) return;

        try {
            setIsDeleting(true);
            await axiosInstance.delete(`/purchase/${purchase._id}`);
            toast.success("Purchase record deleted successfully");
            invalidatePurchaseQueries();
            router.push("/purchase");
        } catch (err) {
            toast.error(err?.response?.data?.message || "Failed to delete purchase record");
            setIsDeleting(false);
        }
    };

    const analytics = useMemo(() => {
        if (!purchase) return null;

        const isExchange = Boolean(
            purchase.isExchange || purchase.purchaseType === "exchange"
        );
        const exchangeSlug = purchase.exchangeId || purchase.exchangeNo || "";
        const invoiceDisplay = purchase.invoiceNo
            ? `#${purchase.invoiceNo}`
            : `PO-${String(purchase._id || "").slice(-6).toUpperCase()}`;

        const productInfo = purchase.productInfo || null;
        const prodVariants = Array.isArray(productInfo?.variants)
            ? productInfo.variants
            : [];
        const isSimple =
            purchase.productType === "simple" ||
            productInfo?.productType === "simple";
        const rawVariants = Array.isArray(purchase.variants)
            ? purchase.variants
            : [];

        const shippingCost = roundMoney(Number(purchase.shippingCost) || 0);
        const extraCost = roundMoney(Number(purchase.extraCost) || 0);
        const totalExtraPool = isExchange
            ? 0
            : Math.round(Math.max(0, shippingCost + extraCost));

        // Equal per-unit integer allocation across variants (exact total, zero decimals)
        let remExtraPool = totalExtraPool;
        let remUnitsForExtra = rawVariants.reduce(
            (sum, rv) => sum + Math.max(0, Number(rv.quantity) || 0),
            0
        );
        const computedVariantExtraShares = rawVariants.map((rv) => {
            const q = Math.max(0, Number(rv.quantity) || 0);
            if (q <= 0 || remUnitsForExtra <= 0 || remExtraPool <= 0) return 0;
            const share =
                q >= remUnitsForExtra
                    ? remExtraPool
                    : Math.round((remExtraPool * q) / remUnitsForExtra);
            remExtraPool = Math.max(0, remExtraPool - share);
            remUnitsForExtra = Math.max(0, remUnitsForExtra - q);
            return share;
        });

        let totalLiveRemaining = 0;
        let totalLiveSold = 0;
        let totalReturned = 0;
        let hasLiveTelemetry = false;
        let computedSubtotal = 0;
        let projectedResaleTotal = 0;
        let variantsWithResale = 0;

        const enrichedVariants = rawVariants.map((v, idx) => {
            const orderedQty = Number(v.quantity) || 0;
            const returnedQty = Number(v.returnedQuantity) || 0;
            const unitCost = Number(v.purchasePrice) || 0;
            const baseAllocatedExtraCost =
                !isExchange && v.allocatedExtraCost !== undefined && v.allocatedExtraCost !== null
                    ? Math.round(Math.max(0, Number(v.allocatedExtraCost) || 0))
                    : (computedVariantExtraShares[idx] || 0);
            const returnSendingExtraCost = Math.round(Math.max(0, Number(v.returnSendingExtraCost) || 0));
            const allocatedExtraCost = baseAllocatedExtraCost + returnSendingExtraCost;
            const unitExtraCost = isExchange
                ? (orderedQty > 0 ? Math.round(extraCost / orderedQty) : 0)
                : (orderedQty > 0 ? Math.round(allocatedExtraCost / orderedQty) : 0);
            const effectiveUnitCost = Math.round(unitCost + unitExtraCost);
            const rawRetailPrice = Number(v.retailPrice) || 0;
            const rawMrp = Number(v.mrp) || 0;
            const explicitPriceType =
                v.priceType || purchase.exchangeDetails?.resalePriceType || "";

            let retailPrice = rawRetailPrice;
            let mrp = rawMrp;
            if (isExchange) {
                if (explicitPriceType === "retailPrice") {
                    retailPrice = rawRetailPrice || rawMrp;
                    mrp = 0;
                } else if (
                    explicitPriceType === "mrp" ||
                    !(rawRetailPrice > 0 && rawMrp > 0 && rawRetailPrice !== rawMrp)
                ) {
                    mrp = rawMrp || rawRetailPrice;
                    retailPrice = 0;
                }
            }

            const unitSellPrice = mrp || retailPrice || 0;
            const lineSubtotal = roundMoney(orderedQty * unitCost);
            const lineResaleValue = roundMoney(orderedQty * unitSellPrice);
            const retailProfit =
                retailPrice > 0 ? Math.round(retailPrice - effectiveUnitCost) : 0;
            const mrpProfit =
                mrp > 0 ? Math.round(mrp - effectiveUnitCost) : 0;
            const unitProfit =
                unitSellPrice > 0 ? Math.round(unitSellPrice - effectiveUnitCost) : 0;

            computedSubtotal += lineSubtotal;
            if (unitSellPrice > 0) {
                projectedResaleTotal += lineResaleValue;
                variantsWithResale += 1;
            }

            const prodVar = findProductVariantForPurchase(
                prodVariants,
                v,
                isSimple
            );
            const batch = prodVar
                ? findMatchingBatchInVariant(prodVar.batches, purchase, v)
                : null;

            let liveRemaining = null;
            let liveSold = null;
            if (batch) {
                hasLiveTelemetry = true;
                liveRemaining = Math.max(0, Number(batch.remainingQuantity) || 0);
                const received = Number(batch.receivedQuantity) || orderedQty;
                liveSold = Math.max(0, received - liveRemaining - returnedQty);
                totalLiveRemaining += liveRemaining;
                totalLiveSold += liveSold;
            }
            totalReturned += returnedQty;

            const normalizedImeis = normalizeImeiList(v.imeis);
            const returnedSet = new Set(
                normalizeImeiList(v.returnedImeis).map((x) => x.imei1.toLowerCase())
            );
            const batchImeiList = normalizeImeiList(batch?.imeis);
            const batchImeiSet = new Set(
                batchImeiList.map((x) => x.imei1.toLowerCase())
            );
            const prodImeiSet = new Set(
                normalizeImeiList(prodVar?.imeis).map((x) => x.imei1.toLowerCase())
            );

            const imeiEntries = normalizedImeis.map((im) => {
                const key = im.imei1.toLowerCase();
                let status = "recorded";
                if (returnedSet.has(key)) {
                    status = "returned";
                } else if (!productInfo || !prodVar) {
                    status = "recorded";
                } else if (batch && Number(batch.remainingQuantity) === 0) {
                    status = "sold";
                } else if (
                    batch &&
                    Number(batch.remainingQuantity) >=
                        (Number(batch.receivedQuantity) || orderedQty)
                ) {
                    status = "in_stock";
                } else if (batchImeiList.length > 0) {
                    status = batchImeiSet.has(key) ? "in_stock" : "sold";
                } else {
                    status = prodImeiSet.has(key) ? "in_stock" : "sold";
                }
                return {
                    ...im,
                    status,
                };
            });

            return {
                ...v,
                index: idx + 1,
                title:
                    v.title ||
                    (Array.isArray(v.combination) && v.combination.length > 0
                        ? v.combination.join(" / ")
                        : `Variant #${idx + 1}`),
                orderedQty,
                returnedQty,
                unitCost,
                allocatedExtraCost,
                unitExtraCost,
                effectiveUnitCost,
                retailPrice,
                mrp,
                retailProfit,
                mrpProfit,
                unitSellPrice,
                lineSubtotal,
                lineResaleValue,
                unitProfit,
                hasLiveBatch: Boolean(batch),
                liveRemaining,
                liveSold,
                imeiEntries,
            };
        });

        const subtotal = roundMoney(
            purchase.subtotal !== undefined && purchase.subtotal !== null
                ? Number(purchase.subtotal)
                : computedSubtotal
        );
        const totalCost = roundMoney(
            purchase.totalCost !== undefined && purchase.totalCost !== null
                ? Number(purchase.totalCost)
                : subtotal +
                      (purchase.includeShippingInTotal ? shippingCost : 0) +
                      (purchase.includeExtraInTotal ? extraCost : 0)
        );
        const paidAmount = roundMoney(Number(purchase.paidAmount) || 0);
        const dueAmount = roundMoney(
            purchase.dueAmount !== undefined && purchase.dueAmount !== null
                ? Math.max(0, Number(purchase.dueAmount))
                : Math.max(0, totalCost - paidAmount)
        );
        const netCost = roundMoney(
            Math.max(0, totalCost - (Number(purchase.refundAmount) || 0))
        );
        const netPaid = roundMoney(
            Math.max(0, paidAmount - (Number(purchase.cashRefunded) || 0))
        );
        const paidPercent =
            dueAmount <= 0
                ? 100
                : netCost > 0
                  ? Math.min(100, Math.max(0, Math.round((netPaid / netCost) * 100)))
                  : 0;

        const totalUnits =
            Number(purchase.totalQuantity) ||
            enrichedVariants.reduce((sum, v) => sum + v.orderedQty, 0);
        const totalVariants =
            Number(purchase.totalVariants) || enrichedVariants.length;

        const allImeiRows = enrichedVariants.flatMap((v) =>
            v.imeiEntries.map((im, iIdx) => ({
                id: `${v.variantId || v.index}-${im.imei1}-${iIdx}`,
                variantTitle: v.title,
                variantId: v.variantId || "",
                barcode: v.barcode || "",
                unitCost: v.unitCost,
                unitExtraCost: v.unitExtraCost,
                imei1: im.imei1,
                imei2: im.imei2,
                status: im.status,
            }))
        );

        const totalImeis =
            Number(purchase.totalImeis) || allImeiRows.length;

        const hasProjectedResale = variantsWithResale > 0;
        const totalProfitCostBasis = Math.round(
            subtotal + (isExchange ? extraCost : totalExtraPool)
        );
        const projectedProfit = hasProjectedResale
            ? Math.round(projectedResaleTotal - totalProfitCostBasis)
            : 0;
        const projectedMarginPct =
            hasProjectedResale && totalProfitCostBasis > 0
                ? roundMoney((projectedProfit / totalProfitCostBasis) * 100)
                : 0;

        const supplier = getSafeSupplier(purchase);
        const payments = Array.isArray(purchase.payments) ? purchase.payments : [];
        const returns = Array.isArray(purchase.returns) ? purchase.returns : [];
        const warrantyClaims = Array.isArray(purchase.warrantyClaims)
            ? purchase.warrantyClaims
            : [];
        const rawImage =
            productInfo?.images?.[0]?.url ||
            productInfo?.images?.[0] ||
            productInfo?.image ||
            null;
        const productImage = rawImage ? customizeImageWidth(rawImage, 240) : null;

        return {
            isExchange,
            exchangeSlug,
            invoiceDisplay,
            productInfo,
            productImage,
            supplier,
            enrichedVariants,
            allImeiRows,
            payments,
            returns,
            warrantyClaims,
            subtotal,
            shippingCost,
            extraCost,
            totalCost,
            paidAmount,
            dueAmount,
            paidPercent,
            totalUnits,
            totalVariants,
            totalImeis,
            totalLiveRemaining,
            totalLiveSold,
            totalReturned,
            hasLiveTelemetry,
            hasProjectedResale,
            projectedResaleTotal: roundMoney(projectedResaleTotal),
            projectedProfit,
            projectedMarginPct,
        };
    }, [purchase]);

    const filteredVariants = useMemo(() => {
        if (!analytics) return [];
        const q = variantSearch.trim().toLowerCase();
        if (!q) return analytics.enrichedVariants;
        return analytics.enrichedVariants.filter((v) => {
            const hay = `${v.title} ${v.barcode || ""} ${v.variantId || ""}`.toLowerCase();
            return hay.includes(q);
        });
    }, [analytics, variantSearch]);

    const filteredImeiRows = useMemo(() => {
        if (!analytics) return [];
        const q = imeiSearch.trim().toLowerCase();
        return analytics.allImeiRows.filter((row) => {
            if (imeiStatusFilter !== "all" && row.status !== imeiStatusFilter) {
                return false;
            }
            if (!q) return true;
            const hay = `${row.imei1} ${row.imei2 || ""} ${row.variantTitle} ${row.barcode}`.toLowerCase();
            return hay.includes(q);
        });
    }, [analytics, imeiSearch, imeiStatusFilter]);

    const imeiCounts = useMemo(() => {
        if (!analytics) return { all: 0, in_stock: 0, sold: 0, returned: 0 };
        return analytics.allImeiRows.reduce(
            (acc, row) => {
                acc.all += 1;
                if (row.status === "in_stock") acc.in_stock += 1;
                else if (row.status === "sold") acc.sold += 1;
                else if (row.status === "returned") acc.returned += 1;
                return acc;
            },
            { all: 0, in_stock: 0, sold: 0, returned: 0 }
        );
    }, [analytics]);

    // -------------------------------------------------------------
    // Loading Skeleton
    // -------------------------------------------------------------
    if (isLoading) {
        return (
            <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6 animate-pulse">
                <div className="flex items-center justify-between gap-4">
                    <div className="h-9 w-56 bg-slate-200 rounded-xl" />
                    <div className="flex gap-2">
                        <div className="h-9 w-24 bg-slate-200 rounded-xl" />
                        <div className="h-9 w-28 bg-slate-200 rounded-xl" />
                        <div className="h-9 w-24 bg-slate-200 rounded-xl" />
                    </div>
                </div>
                <div className="h-32 bg-white border border-slate-200 rounded-2xl p-6" />
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((n) => (
                        <div
                            key={n}
                            className="h-28 bg-white border border-slate-200 rounded-2xl p-5"
                        />
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 h-52 bg-white border border-slate-200 rounded-2xl" />
                    <div className="lg:col-span-5 h-52 bg-white border border-slate-200 rounded-2xl" />
                </div>
                <div className="h-72 bg-white border border-slate-200 rounded-2xl" />
            </div>
        );
    }

    // -------------------------------------------------------------
    // Error / Not Found State
    // -------------------------------------------------------------
    if (isError || !purchase || !analytics) {
        const errMsg =
            error?.response?.data?.message ||
            error?.message ||
            "We could not locate this purchase record.";

        return (
            <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto min-h-[70vh] flex items-center justify-center">
                <div
                    role="alert"
                    className="w-full bg-white border border-rose-200 rounded-2xl p-8 text-center shadow-2xs space-y-4"
                >
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                        <AlertCircle size={28} aria-hidden="true" />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-xl font-bold text-slate-900">
                            Purchase Record Unavailable
                        </h1>
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                            {errMsg}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => refetch()}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                        >
                            <RefreshCw size={15} aria-hidden="true" />
                            Retry
                        </button>
                        <Link
                            href="/purchase"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                        >
                            <ArrowLeft size={15} aria-hidden="true" />
                            Back to Purchases
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const paymentMeta = getPaymentStatusMeta(
        purchase.paymentStatus,
        analytics.dueAmount
    );
    const PaymentIcon = paymentMeta.Icon;
    const conditionMeta = getConditionMeta(purchase.condition);
    const productStatusMeta = analytics.productInfo
        ? getProductStatusMeta(analytics.productInfo.status)
        : null;
    const warrantyMonths = Number(purchase.warranty) || 0;
    const hasReturns =
        analytics.returns.length > 0 ||
        analytics.warrantyClaims.length > 0 ||
        (Number(purchase.refundAmount) || 0) > 0 ||
        (purchase.returnStatus && purchase.returnStatus !== "none");

    return (
        <div className="p-4 sm:p-6 lg:p-8  space-y-6  min-h-screen">
            {/* ------------------------------------------------------------- */}
            {/* Top Navigation & Action Toolbar (Hidden on Print)             */}
            {/* ------------------------------------------------------------- */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2.5 flex-wrap">
                    <Link
                        href="/purchase"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        Purchases
                    </Link>
                    <span className="text-slate-300" aria-hidden="true">
                        /
                    </span>
                    <span className="text-xs font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
                        {analytics.invoiceDisplay}
                    </span>
                </nav>

                <div className="flex flex-wrap items-center gap-2">
                    {!analytics.isExchange ? (
                        <>
                            {analytics.dueAmount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setIsPayDueOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                                >
                                    <DollarSign size={14} aria-hidden="true" />
                                    Record Payment
                                </button>
                            )}

                            <TooltipWrapper text="Quickly update invoice number, purchase date, shipping/extra fees, and notes.">
                                <button
                                    type="button"
                                    onClick={() => setIsEditOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                                >
                                    <Edit size={14} aria-hidden="true" />
                                    Quick Edit
                                </button>
                            </TooltipWrapper>

                            <TooltipWrapper text="Edit product variants, quantities, buy/sell prices, and IMEIs.">
                                <Link
                                    href={`/purchase/${purchase._id}/edit`}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                                >
                                    <SlidersHorizontal size={14} aria-hidden="true" />
                                    Advanced Edit
                                </Link>
                            </TooltipWrapper>

                            <button
                                type="button"
                                onClick={() => setIsReturnOpen(true)}
                                disabled={
                                    purchase.returnStatus === "full" ||
                                    (analytics.hasLiveTelemetry &&
                                        analytics.totalLiveRemaining <= 0)
                                }
                                title={
                                    purchase.returnStatus === "full" ||
                                    (analytics.hasLiveTelemetry &&
                                        analytics.totalLiveRemaining <= 0)
                                        ? "No unsold stock remaining to return"
                                        : "Return items from this purchase (or supplier) to supplier"
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
                            >
                                <RotateCcw size={14} aria-hidden="true" />
                                Return to Supplier
                            </button>

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                            >
                                <Printer size={14} aria-hidden="true" />
                                Print
                            </button>

                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={isDeleting}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
                            >
                                <Trash2 size={14} aria-hidden="true" />
                                {isDeleting ? "Deleting..." : "Delete"}
                            </button>
                        </>
                    ) : (
                        <>
                            {analytics.exchangeSlug && (
                                <>
                                    <Link
                                        href={`/all-exchange/${analytics.exchangeSlug}`}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                                    >
                                        <ExternalLink size={14} aria-hidden="true" />
                                        View Exchange
                                    </Link>
                                    <Link
                                        href={`/all-exchange/${analytics.exchangeSlug}/edit`}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                                    >
                                        <Edit size={14} aria-hidden="true" />
                                        Edit Exchange
                                    </Link>
                                </>
                            )}

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                            >
                                <Printer size={14} aria-hidden="true" />
                                Print
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* Exchange Origin Notice Banner                                 */}
            {/* ------------------------------------------------------------- */}
            {analytics.isExchange && (
                <div className="bg-teal-50 border border-teal-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:border-slate-300">
                    <div className="flex items-start sm:items-center gap-2.5 text-xs text-teal-900">
                        <ArrowRightLeft
                            size={16}
                            aria-hidden="true"
                            className="text-teal-600 shrink-0 mt-0.5 sm:mt-0"
                        />
                        <span>
                            This purchase receipt was automatically recorded from{" "}
                            <strong className="font-semibold">
                                Exchange {purchase.exchangeNo || analytics.exchangeSlug}
                            </strong>
                            . Edits and deletions are managed through the Exchange module to keep
                            exchange ledgers and inventory synced.
                        </span>
                    </div>
                </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* Document Identity Header Card                                 */}
            {/* ------------------------------------------------------------- */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                                <Wallet size={20} aria-hidden="true" />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono tabular-nums">
                                        {analytics.invoiceDisplay}
                                    </h1>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleCopy(
                                                purchase.invoiceNo ||
                                                    analytics.invoiceDisplay,
                                                "purchase-id",
                                                "Purchase ID"
                                            )
                                        }
                                        aria-label="Copy purchase ID"
                                        title="Copy purchase ID"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 text-[11px] font-medium transition-colors cursor-pointer print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                        {copiedKey === "purchase-id" ? (
                                            <>
                                                <Check
                                                    size={12}
                                                    aria-hidden="true"
                                                    className="text-emerald-600"
                                                />
                                                <span className="text-emerald-700">
                                                    Copied
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={12} aria-hidden="true" />
                                                <span>Copy</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Purchase Order &amp; Inventory Receipt •{" "}
                                    <span className="font-medium text-slate-700">
                                        {purchase.productName ||
                                            analytics.productInfo?.name ||
                                            "Unnamed Product"}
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
                                    <Truck size={12} aria-hidden="true" />
                                )}
                                {analytics.isExchange ? "Device Exchange" : "Wholesale Purchase"}
                            </span>

                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${conditionMeta.cls}`}
                            >
                                <Tag size={12} aria-hidden="true" />
                                {conditionMeta.label}
                            </span>

                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium">
                                <ShieldCheck size={12} aria-hidden="true" className="text-slate-500" />
                                {warrantyMonths > 0
                                    ? `${warrantyMonths} Mo Warranty`
                                    : "No Warranty"}
                            </span>

                            {purchase.hasImei && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium">
                                    <Smartphone
                                        size={12}
                                        aria-hidden="true"
                                        className="text-slate-500"
                                    />
                                    IMEI Tracked
                                </span>
                            )}

                            {hasReturns && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border bg-rose-50 text-rose-700 border-rose-200 text-xs font-semibold">
                                    <RotateCcw size={12} aria-hidden="true" />
                                    Return: {String(purchase.returnStatus || "partial")}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-x-6 gap-y-2 text-xs text-slate-600 lg:text-right border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 shrink-0">
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <Calendar size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Purchase Date:</span>
                            <strong className="font-semibold text-slate-900 font-mono tabular-nums">
                                {formatDate(purchase.purchaseDate || purchase.createdAt)}
                            </strong>
                        </div>
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <Clock size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Recorded:</span>
                            <span className="font-mono tabular-nums text-slate-700">
                                {formatDate(purchase.createdAt, "dd MMM yyyy, hh:mm a")}
                            </span>
                        </div>
                        <div className="flex lg:justify-end items-center gap-1.5">
                            <CreditCard size={13} aria-hidden="true" className="text-slate-400" />
                            <span>Method:</span>
                            <span className="font-semibold text-slate-800">
                                {purchase.paymentMethod || "—"}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* ------------------------------------------------------------- */}
            {/* 4-Column KPI Strip                                            */}
            {/* ------------------------------------------------------------- */}
            <section
                aria-label="Purchase key metrics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
            >
                {/* KPI 1: Total Investment */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Total Investment
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                            <Wallet size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {formatCurrency(analytics.totalCost)}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                        Subtotal {formatCurrency(analytics.subtotal)}
                        {analytics.shippingCost > 0 || analytics.extraCost > 0
                            ? ` + Extra ${formatCurrency(
                                  (purchase.includeShippingInTotal
                                      ? analytics.shippingCost
                                      : 0) +
                                      (purchase.includeExtraInTotal
                                          ? analytics.extraCost
                                          : 0)
                              )}`
                            : " • No added fees"}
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
                        <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                            {formatCurrency(analytics.paidAmount)}
                        </p>
                        <span
                            className={`text-xs font-semibold font-mono tabular-nums ${
                                analytics.dueAmount > 0
                                    ? "text-rose-600"
                                    : "text-emerald-600"
                            }`}
                        >
                            {analytics.dueAmount > 0
                                ? `Due ${formatCurrency(analytics.dueAmount)}`
                                : "Settled"}
                        </span>
                    </div>
                    <div className="mt-2.5 space-y-1">
                        <div
                            role="progressbar"
                            aria-label="Payment settlement progress"
                            aria-valuenow={analytics.paidPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
                        >
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                    analytics.dueAmount > 0
                                        ? "bg-amber-500"
                                        : "bg-emerald-500"
                                }`}
                                style={{ width: `${analytics.paidPercent}%` }}
                            />
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {analytics.paidPercent}% paid • {analytics.payments.length}{" "}
                            {analytics.payments.length === 1 ? "entry" : "entries"}
                        </p>
                    </div>
                </div>

                {/* KPI 3: Stock & Live Telemetry */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <InfoTooltip text="Total units bought on this invoice vs how many from this exact batch are still in stock, sold, or returned.">
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 w-fit">
                                Units &amp; Live Stock
                            </p>
                        </InfoTooltip>
                        <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                            <Boxes size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {analytics.totalUnits}{" "}
                        <span className="text-sm font-semibold text-slate-500 font-sans">
                            {analytics.totalUnits === 1 ? "Unit" : "Units"} across{" "}
                            {analytics.totalVariants}{" "}
                            {analytics.totalVariants === 1 ? "Variant" : "Variants"}
                        </span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {analytics.hasLiveTelemetry ? (
                            <>
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold font-mono tabular-nums">
                                    {analytics.totalLiveRemaining} In Stock
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-semibold font-mono tabular-nums">
                                    {analytics.totalLiveSold} Sold
                                </span>
                                {analytics.totalReturned > 0 && (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold font-mono tabular-nums">
                                        {analytics.totalReturned} Returned
                                    </span>
                                )}
                            </>
                        ) : (
                            <span className="text-slate-500">
                                {analytics.totalImeis > 0
                                    ? `${analytics.totalImeis} IMEIs logged`
                                    : "Live batch telemetry unavailable"}
                            </span>
                        )}
                    </div>
                </div>

                {/* KPI 4: Est. Resale Valuation */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs print:shadow-none print:border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                        <InfoTooltip text="Projected total revenue and profit margin if all units from this purchase sell at their set Retail/MRP price.">
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 w-fit">
                                Est. Resale Value
                            </p>
                        </InfoTooltip>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <TrendingUp size={16} aria-hidden="true" />
                        </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {analytics.hasProjectedResale
                            ? formatCurrency(analytics.projectedResaleTotal)
                            : "—"}
                    </p>
                    <p className="mt-1.5 text-xs font-mono tabular-nums">
                        {analytics.hasProjectedResale ? (
                            <span
                                className={
                                    analytics.projectedProfit >= 0
                                        ? "text-emerald-700 font-semibold"
                                        : "text-rose-600 font-semibold"
                                }
                            >
                                {analytics.projectedProfit >= 0 ? "+" : ""}
                                {formatCurrency(analytics.projectedProfit)} est. margin (
                                {analytics.projectedMarginPct}%)
                            </span>
                        ) : (
                            <span className="text-slate-500 font-sans">
                                {analytics.isExchange
                                    ? "MRP not specified"
                                    : "Retail / MRP not specified"}
                            </span>
                        )}
                    </p>
                </div>
            </section>

            {/* ------------------------------------------------------------- */}
            {/* 2-Column Product & Supplier Context Grid                      */}
            {/* ------------------------------------------------------------- */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Target Product Card */}
                <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Package
                                    size={16}
                                    aria-hidden="true"
                                    className="text-blue-600"
                                />
                                Target Product
                            </h2>
                            {analytics.productInfo && purchase.productId && (
                                <Link
                                    href={`/product/${purchase.productId}`}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg px-2 py-1"
                                >
                                    View Product
                                    <ExternalLink size={12} aria-hidden="true" />
                                </Link>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 items-start">
                            <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                {analytics.productImage ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                        src={analytics.productImage}
                                        alt={
                                            purchase.productName ||
                                            analytics.productInfo?.name ||
                                            "Product image"
                                        }
                                        className="w-full h-full object-contain p-1.5"
                                    />
                                ) : (
                                    <Package
                                        size={28}
                                        aria-hidden="true"
                                        className="text-slate-300"
                                    />
                                )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                                        {purchase.productName ||
                                            analytics.productInfo?.name ||
                                            "Unnamed Product"}
                                    </h3>
                                    {productStatusMeta && (
                                        <span
                                            className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${productStatusMeta.cls}`}
                                        >
                                            {productStatusMeta.label}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                                    <div>
                                        <span className="text-slate-400 block">Brand</span>
                                        <span className="font-semibold text-slate-800">
                                            {analytics.productInfo?.brand || "—"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block">Model</span>
                                        <span className="font-semibold text-slate-800">
                                            {analytics.productInfo?.model || "—"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block">Category</span>
                                        <span className="font-semibold text-slate-800">
                                            {analytics.productInfo?.category || "—"}
                                        </span>
                                    </div>
                                    <div>
                                        <InfoTooltip text="Total current stock of this product across the entire store (including units from other purchases or suppliers).">
                                            <span className="text-slate-400 block w-fit">
                                                Store Total Stock
                                            </span>
                                        </InfoTooltip>
                                        <span className="font-semibold text-slate-900 font-mono tabular-nums">
                                            {analytics.productInfo?.quantity !== undefined
                                                ? `${analytics.productInfo.quantity} pcs`
                                                : "—"}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {Array.isArray(purchase.variantAttributes) &&
                        purchase.variantAttributes.length > 0 && (
                            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-slate-500 font-medium flex items-center gap-1">
                                    <Layers size={13} aria-hidden="true" />
                                    Attributes:
                                </span>
                                {purchase.variantAttributes.map((attr, idx) => {
                                    const vals = Array.isArray(attr?.values)
                                        ? attr.values
                                        : Array.isArray(attr?.value)
                                          ? attr.value
                                          : [];
                                    return (
                                        <span
                                            key={`${attr.name}-${idx}`}
                                            className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                                        >
                                            <strong className="font-semibold">
                                                {attr.name}:
                                            </strong>{" "}
                                            {vals.join(", ") || "—"}
                                        </span>
                                    );
                                })}
                            </div>
                        )}
                </div>

                {/* Supplier / Vendor Card */}
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Building2
                                size={16}
                                aria-hidden="true"
                                className="text-blue-600"
                            />
                            {analytics.supplier.type === "customer"
                                ? "Exchange Customer"
                                : "Supplier / Vendor"}
                        </h2>
                        <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                                analytics.supplier.type === "customer"
                                    ? "bg-teal-50 text-teal-700 border-teal-200"
                                    : "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                        >
                            {analytics.supplier.type}
                        </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                        <div className="flex items-center gap-2.5">
                            <User
                                size={14}
                                aria-hidden="true"
                                className="text-slate-400 shrink-0"
                            />
                            <span className="text-sm font-bold text-slate-900">
                                {analytics.supplier.name}
                            </span>
                        </div>

                        {analytics.supplier.contactPerson && (
                            <div className="flex items-center gap-2.5 text-slate-600">
                                <span className="text-slate-400 w-3.5 text-center shrink-0">
                                    •
                                </span>
                                <span>
                                    Contact:{" "}
                                    <strong className="font-semibold text-slate-800">
                                        {analytics.supplier.contactPerson}
                                    </strong>
                                </span>
                            </div>
                        )}

                        <div className="flex items-center gap-2.5 text-slate-600">
                            <Phone
                                size={14}
                                aria-hidden="true"
                                className="text-slate-400 shrink-0"
                            />
                            {analytics.supplier.phone ? (
                                <a
                                    href={`tel:${analytics.supplier.phone}`}
                                    className="font-mono font-medium text-slate-800 hover:text-blue-600"
                                >
                                    {analytics.supplier.phone}
                                </a>
                            ) : (
                                <span className="text-slate-400">No phone recorded</span>
                            )}
                        </div>

                        {analytics.supplier.email && (
                            <div className="flex items-center gap-2.5 text-slate-600">
                                <Mail
                                    size={14}
                                    aria-hidden="true"
                                    className="text-slate-400 shrink-0"
                                />
                                <a
                                    href={`mailto:${analytics.supplier.email}`}
                                    className="font-medium text-slate-800 hover:text-blue-600 truncate"
                                >
                                    {analytics.supplier.email}
                                </a>
                            </div>
                        )}

                        {analytics.supplier.nid && (
                            <div className="flex items-center gap-2.5 text-slate-600">
                                <Hash
                                    size={14}
                                    aria-hidden="true"
                                    className="text-slate-400 shrink-0"
                                />
                                <span>
                                    NID:{" "}
                                    <span className="font-mono font-medium text-slate-800">
                                        {analytics.supplier.nid}
                                    </span>
                                </span>
                            </div>
                        )}

                        <div className="flex items-start gap-2.5 text-slate-600">
                            <MapPin
                                size={14}
                                aria-hidden="true"
                                className="text-slate-400 shrink-0 mt-0.5"
                            />
                            <span>
                                {analytics.supplier.address || "No address provided"}
                            </span>
                        </div>
                    </div>

                    {(purchase.notes || purchase.paymentNote) && (
                        <div className="pt-3 border-t border-slate-100 space-y-1.5">
                            {purchase.notes && (
                                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700">
                                    <span className="font-semibold text-slate-900">
                                        Purchase Note:{" "}
                                    </span>
                                    {purchase.notes}
                                </div>
                            )}
                            {purchase.paymentNote && (
                                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700">
                                    <span className="font-semibold text-slate-900">
                                        Payment Ref:{" "}
                                    </span>
                                    {purchase.paymentNote}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </section>

            {/* ------------------------------------------------------------- */}
            {/* Purchased Variants Breakdown Table                            */}
            {/* ------------------------------------------------------------- */}
            <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Layers
                                size={16}
                                aria-hidden="true"
                                className="text-blue-600"
                            />
                            Purchased Variants Breakdown
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                {analytics.enrichedVariants.length}
                            </span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Per-variant cost basis, retail pricing, and live remaining batch stock.
                        </p>
                    </div>

                    {analytics.enrichedVariants.length > 4 && (
                        <div className="relative w-full sm:w-64 print:hidden">
                            <Search
                                size={14}
                                aria-hidden="true"
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="text"
                                value={variantSearch}
                                onChange={(e) => setVariantSearch(e.target.value)}
                                placeholder="Filter variants or barcode..."
                                aria-label="Filter variants or barcode"
                                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                            />
                            {variantSearch && (
                                <button
                                    type="button"
                                    onClick={() => setVariantSearch("")}
                                    aria-label="Clear variant filter"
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
                                <th className="py-3 px-4 font-semibold">Variant &amp; Specs</th>
                                <th className="py-3 px-4 font-semibold">Barcode</th>
                                <th className="py-3 px-4 font-semibold text-right">
                                    Unit Cost
                                </th>
                                <th className="py-3 px-4 font-semibold text-right">
                                    Retail Price
                                </th>
                                <th className="py-3 px-4 font-semibold text-right">
                                    MRP
                                </th>
                                <th className="py-3 px-4 font-semibold">
                                    Qty &amp; Live Status
                                </th>
                                <th className="py-3 px-4 font-semibold text-right">
                                    Line Subtotal
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredVariants.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="py-8 text-center text-slate-500"
                                    >
                                        No variants match your filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredVariants.map((v) => (
                                    <tr
                                        key={`${v.variantId || v.index}-${v.index}`}
                                        className="hover:bg-slate-50/70 transition-colors"
                                    >
                                        <td className="py-3.5 px-4 font-mono text-slate-400 tabular-nums align-top">
                                            {v.index}
                                        </td>
                                        <td className="py-3.5 px-4 align-top space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-semibold text-slate-900 text-sm">
                                                    {v.title}
                                                </span>
                                                {v.variantId && (
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                                                        {v.variantId}
                                                    </span>
                                                )}
                                            </div>
                                            {Array.isArray(v.attributes) &&
                                                v.attributes.length > 0 && (
                                                    <div className="flex flex-wrap gap-1">
                                                        {v.attributes.map((a, aIdx) => (
                                                            <span
                                                                key={`${a.name}-${aIdx}`}
                                                                className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-600"
                                                            >
                                                                {a.name}:{" "}
                                                                <strong className="text-slate-800">
                                                                    {a.value}
                                                                </strong>
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            {(v.batteryHealth || v.physicalGrade) && (
                                                <div className="flex flex-wrap gap-1.5 text-[11px]">
                                                    {v.batteryHealth && (
                                                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                                                            Battery {v.batteryHealth}%
                                                        </span>
                                                    )}
                                                    {v.physicalGrade && (
                                                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 capitalize">
                                                            Grade: {v.physicalGrade}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 align-top">
                                            {v.barcode ? (
                                                <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg">
                                                    <Barcode
                                                        size={13}
                                                        aria-hidden="true"
                                                        className="text-slate-400"
                                                    />
                                                    <span>{v.barcode}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleCopy(
                                                                v.barcode,
                                                                `bar-${v.index}`,
                                                                "Barcode"
                                                            )
                                                        }
                                                        aria-label={`Copy barcode ${v.barcode}`}
                                                        className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                    >
                                                        {copiedKey ===
                                                        `bar-${v.index}` ? (
                                                            <Check
                                                                size={12}
                                                                aria-hidden="true"
                                                                className="text-emerald-600"
                                                            />
                                                        ) : (
                                                            <Copy
                                                                size={12}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums align-top">
                                            <div>{formatCurrency(v.unitCost)}</div>
                                            {v.unitExtraCost > 0 && (
                                                <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                                                    +{formatCurrency(v.unitExtraCost)} extra/pc
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right align-top">
                                            {v.retailPrice > 0 ? (
                                                <div className="font-mono tabular-nums space-y-0.5">
                                                    <div className="font-semibold text-slate-900">
                                                        {formatCurrency(v.retailPrice)}
                                                    </div>
                                                    <div
                                                        className={`text-[11px] font-medium ${
                                                            v.retailProfit >= 0
                                                                ? "text-emerald-700"
                                                                : "text-rose-600"
                                                        }`}
                                                    >
                                                        {v.retailProfit >= 0 ? "+" : ""}
                                                        {formatCurrency(v.retailProfit)} / pc
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right align-top">
                                            {v.mrp > 0 ? (
                                                <div className="font-mono tabular-nums space-y-0.5">
                                                    <div className="font-semibold text-slate-900">
                                                        {formatCurrency(v.mrp)}
                                                    </div>
                                                    <div
                                                        className={`text-[11px] font-medium ${
                                                            v.mrpProfit >= 0
                                                                ? "text-emerald-700"
                                                                : "text-rose-600"
                                                        }`}
                                                    >
                                                        {v.mrpProfit >= 0 ? "+" : ""}
                                                        {formatCurrency(v.mrpProfit)} / pc
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 align-top space-y-1.5">
                                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                                {v.orderedQty}{" "}
                                                <span className="font-sans font-normal text-slate-500">
                                                    received
                                                </span>
                                            </div>
                                            {v.hasLiveBatch && (
                                                <div className="flex flex-wrap gap-1 text-[11px] font-mono tabular-nums">
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                                        {v.liveRemaining} Left
                                                    </span>
                                                    {v.liveSold > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                                            {v.liveSold} Sold
                                                        </span>
                                                    )}
                                                    {v.returnedQty > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                                                            {v.returnedQty} Ret
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums align-top">
                                            {formatCurrency(v.lineSubtotal)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        <tfoot>
                            <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                                <td colSpan={6} className="py-3 px-4 text-right text-xs">
                                    Total ({analytics.totalVariants}{" "}
                                    {analytics.totalVariants === 1 ? "Variant" : "Variants"})
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-xs">
                                    {analytics.totalUnits} Units
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-sm">
                                    {formatCurrency(analytics.subtotal)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </section>

            {/* ------------------------------------------------------------- */}
            {/* Hardware IMEI / Serial Registry                               */}
            {/* ------------------------------------------------------------- */}
            {(purchase.hasImei || analytics.allImeiRows.length > 0) && (
                <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Smartphone
                                    size={16}
                                    aria-hidden="true"
                                    className="text-blue-600"
                                />
                                Hardware IMEI / Serial Registry
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                    {analytics.allImeiRows.length}
                                </span>
                            </h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Tracked device serials with live inventory disposition.
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 print:hidden">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                    { id: "all", label: `All (${imeiCounts.all})` },
                                    {
                                        id: "in_stock",
                                        label: `In Stock (${imeiCounts.in_stock})`,
                                    },
                                    { id: "sold", label: `Sold (${imeiCounts.sold})` },
                                    ...(imeiCounts.returned > 0
                                        ? [
                                              {
                                                  id: "returned",
                                                  label: `Returned (${imeiCounts.returned})`,
                                              },
                                          ]
                                        : []),
                                ].map((pill) => (
                                    <button
                                        key={pill.id}
                                        type="button"
                                        onClick={() => setImeiStatusFilter(pill.id)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                            imeiStatusFilter === pill.id
                                                ? "bg-blue-600 text-white border-blue-600"
                                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                        }`}
                                    >
                                        {pill.label}
                                    </button>
                                ))}
                            </div>

                            <div className="relative w-full sm:w-64">
                                <Search
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    type="text"
                                    value={imeiSearch}
                                    onChange={(e) => setImeiSearch(e.target.value)}
                                    placeholder="Search IMEI, variant, barcode..."
                                    aria-label="Search IMEI, variant, or barcode"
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
                        </div>
                    </div>

                    {filteredImeiRows.length === 0 ? (
                        <div className="p-8 text-center space-y-2">
                            <p className="text-sm font-medium text-slate-700">
                                {analytics.allImeiRows.length === 0
                                    ? "No IMEI serial numbers were recorded for this purchase."
                                    : "No IMEIs match the active search or status filter."}
                            </p>
                            {analytics.allImeiRows.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setImeiSearch("");
                                        setImeiStatusFilter("all");
                                    }}
                                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                                >
                                    Reset IMEI filters
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                        <th className="py-2.5 px-4 font-semibold w-10">#</th>
                                        <th className="py-2.5 px-4 font-semibold">Variant</th>
                                        <th className="py-2.5 px-4 font-semibold">IMEI 1</th>
                                        <th className="py-2.5 px-4 font-semibold">IMEI 2</th>
                                        <th className="py-2.5 px-4 font-semibold">Barcode</th>
                                        <th className="py-2.5 px-4 font-semibold text-right">
                                            Unit Cost
                                        </th>
                                        <th className="py-2.5 px-4 font-semibold text-right">
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredImeiRows.map((row, idx) => {
                                        const st = getImeiStatusBadge(row.status);
                                        return (
                                            <tr
                                                key={row.id}
                                                className="hover:bg-slate-50/70 transition-colors"
                                            >
                                                <td className="py-3 px-4 font-mono text-slate-400 tabular-nums">
                                                    {idx + 1}
                                                </td>
                                                <td className="py-3 px-4 font-medium text-slate-800">
                                                    {row.variantTitle}
                                                </td>
                                                <td className="py-3 px-4 font-mono text-slate-900">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <span>{row.imei1}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleCopy(
                                                                    row.imei1,
                                                                    `im1-${row.id}`,
                                                                    "IMEI 1"
                                                                )
                                                            }
                                                            aria-label={`Copy IMEI ${row.imei1}`}
                                                            className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                        >
                                                            {copiedKey ===
                                                            `im1-${row.id}` ? (
                                                                <Check
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-emerald-600"
                                                                />
                                                            ) : (
                                                                <Copy
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                />
                                                            )}
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4 font-mono text-slate-700">
                                                    {row.imei2 ? (
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <span>{row.imei2}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleCopy(
                                                                        row.imei2,
                                                                        `im2-${row.id}`,
                                                                        "IMEI 2"
                                                                    )
                                                                }
                                                                aria-label={`Copy IMEI 2 ${row.imei2}`}
                                                                className="text-slate-400 hover:text-blue-600 cursor-pointer print:hidden"
                                                            >
                                                                {copiedKey ===
                                                                `im2-${row.id}` ? (
                                                                    <Check
                                                                        size={12}
                                                                        aria-hidden="true"
                                                                        className="text-emerald-600"
                                                                    />
                                                                ) : (
                                                                    <Copy
                                                                        size={12}
                                                                        aria-hidden="true"
                                                                    />
                                                                )}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 font-mono text-slate-600">
                                                    {row.barcode || "—"}
                                                </td>
                                                <td className="py-3 px-4 text-right font-mono text-slate-800 tabular-nums">
                                                    <div>{formatCurrency(row.unitCost)}</div>
                                                    {row.unitExtraCost > 0 && (
                                                        <div className="text-[10px] text-slate-500">
                                                            +{formatCurrency(row.unitExtraCost)} extra
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    <span
                                                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}
                                                    >
                                                        {st.label}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 2-Column Financial Accounting & Payment History               */}
            {/* ------------------------------------------------------------- */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Payment History */}
                <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl shadow-2xs print:shadow-none print:border-slate-300 overflow-hidden flex flex-col">
                    <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <CreditCard
                                size={16}
                                aria-hidden="true"
                                className="text-blue-600"
                            />
                            Payment Ledger
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono tabular-nums">
                                {analytics.payments.length}
                            </span>
                        </h2>

                        {analytics.dueAmount > 0 && !analytics.isExchange && (
                            <button
                                type="button"
                                onClick={() => setIsPayDueOpen(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-colors cursor-pointer print:hidden"
                            >
                                <DollarSign size={12} aria-hidden="true" />
                                Add Payment
                            </button>
                        )}
                    </div>

                    {analytics.payments.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 flex-1 flex items-center justify-center">
                            No payment installments recorded yet.
                        </div>
                    ) : (
                        <div className="overflow-x-auto flex-1">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                        <th className="py-2.5 px-4 font-semibold">
                                            Payment ID
                                        </th>
                                        <th className="py-2.5 px-4 font-semibold">Date</th>
                                        <th className="py-2.5 px-4 font-semibold">Method</th>
                                        <th className="py-2.5 px-4 font-semibold">Note</th>
                                        <th className="py-2.5 px-4 font-semibold text-right">
                                            Amount
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {analytics.payments.map((pay, idx) => (
                                        <tr
                                            key={`${pay.paymentId || idx}-${idx}`}
                                            className="hover:bg-slate-50/70 transition-colors"
                                        >
                                            <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                                                <div>{pay.paymentId || `PAY-${idx + 1}`}</div>
                                                {pay.voucherNo && (
                                                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                                                        {pay.voucherNo}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                                {formatDate(pay.date)}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                                                    {pay.method || "Cash"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-slate-600">
                                                <div>{pay.note || "—"}</div>
                                                {pay.remainingDue !== undefined &&
                                                    pay.remainingDue !== null && (
                                                        <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                                                            Remaining:{" "}
                                                            {formatCurrency(pay.remainingDue)}
                                                        </div>
                                                    )}
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                                {formatCurrency(pay.amount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Cost & Settlement Summary */}
                <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none print:border-slate-300 space-y-4">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-2">
                            <FileText
                                size={16}
                                aria-hidden="true"
                                className="text-blue-600"
                            />
                            Cost &amp; Settlement Summary
                        </span>
                        {purchase.hasSupplierReplacement && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Warranty Replacement ({purchase.replacementUnitsCount || 0} pcs)
                            </span>
                        )}
                    </h2>

                    <dl className="space-y-2.5 text-xs">
                        {purchase.hasSupplierReplacement && Number(purchase.grossGoodsValue) > 0 && (
                            <>
                                <div className="flex items-center justify-between text-slate-600">
                                    <dt>Gross Stock Value ({analytics.totalUnits} units)</dt>
                                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                        {formatCurrency(purchase.grossGoodsValue)}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between text-emerald-700 font-semibold">
                                    <dt>Already Paid (Replacement Credit)</dt>
                                    <dd className="font-mono tabular-nums">
                                        -{formatCurrency(purchase.replacementCreditApplied || 0)}
                                    </dd>
                                </div>
                                {Number(purchase.replacementSendingExtraCost) > 0 && (
                                    <div className="flex items-center justify-between text-amber-800 font-semibold">
                                        <dt>Return Sending Extra Cost (On Product Batch)</dt>
                                        <dd className="font-mono tabular-nums">
                                            +{formatCurrency(purchase.replacementSendingExtraCost)}
                                        </dd>
                                    </div>
                                )}
                                {Number(purchase.supplierCreditAppliedToDues) > 0 && (
                                    <div className="flex items-center justify-between text-emerald-700 font-semibold">
                                        <dt>Price Drop Credit Applied to Supplier Dues</dt>
                                        <dd className="font-mono tabular-nums">
                                            +{formatCurrency(purchase.supplierCreditAppliedToDues)}
                                        </dd>
                                    </div>
                                )}
                            </>
                        )}
                        <div className="flex items-center justify-between text-slate-600">
                            <dt>
                                {purchase.hasSupplierReplacement
                                    ? "Net Payable Goods Subtotal"
                                    : `Goods Subtotal (${analytics.totalUnits} units)`}
                            </dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(analytics.subtotal)}
                            </dd>
                        </div>

                        <div className="flex items-center justify-between text-slate-600">
                            <dt className="flex items-center gap-1.5">
                                <span>Shipping Cost</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                        purchase.includeShippingInTotal
                                            ? "bg-blue-50 text-blue-700"
                                            : "bg-slate-100 text-slate-500"
                                    }`}
                                >
                                    {purchase.includeShippingInTotal
                                        ? "Included"
                                        : "Excluded"}
                                </span>
                            </dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(analytics.shippingCost)}
                            </dd>
                        </div>

                        <div className="flex items-center justify-between text-slate-600">
                            <dt className="flex items-center gap-1.5">
                                <span>Extra / Handling Cost</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                        purchase.includeExtraInTotal
                                            ? "bg-blue-50 text-blue-700"
                                            : "bg-slate-100 text-slate-500"
                                    }`}
                                >
                                    {purchase.includeExtraInTotal ? "Included" : "Excluded"}
                                </span>
                            </dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(analytics.extraCost)}
                            </dd>
                        </div>

                        <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-sm font-bold text-slate-900">
                            <dt>Grand Total Cost</dt>
                            <dd className="font-mono tabular-nums">
                                {formatCurrency(analytics.totalCost)}
                            </dd>
                        </div>

                        <div className="flex items-center justify-between text-emerald-700 font-semibold">
                            <dt>Total Paid</dt>
                            <dd className="font-mono tabular-nums">
                                {formatCurrency(analytics.paidAmount)}
                            </dd>
                        </div>

                        {(Number(purchase.refundAmount) || 0) > 0 && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between text-rose-600 font-semibold">
                                    <dt>Returned Value</dt>
                                    <dd className="font-mono tabular-nums">
                                        {formatCurrency(purchase.refundAmount)}
                                    </dd>
                                </div>
                                {(Number(purchase.dueAdjusted) || 0) > 0 && (
                                    <div className="flex items-center justify-between text-amber-700 text-[11px] pl-3">
                                        <dt>Adjusted Against Due</dt>
                                        <dd className="font-mono tabular-nums">
                                            {formatCurrency(purchase.dueAdjusted)}
                                        </dd>
                                    </div>
                                )}
                                {(Number(purchase.cashRefunded) || 0) > 0 && (
                                    <div className="flex items-center justify-between text-emerald-700 text-[11px] pl-3">
                                        <dt>Cash / Credit Refunded</dt>
                                        <dd className="font-mono tabular-nums">
                                            {formatCurrency(purchase.cashRefunded)}
                                        </dd>
                                    </div>
                                )}
                            </div>
                        )}
                    </dl>

                    <div
                        className={`rounded-xl border px-4 py-3 flex items-center justify-between ${
                            analytics.dueAmount > 0
                                ? "bg-rose-50 border-rose-200 text-rose-800"
                                : "bg-emerald-50 border-emerald-200 text-emerald-800"
                        }`}
                    >
                        <span className="text-xs font-semibold">
                            {analytics.dueAmount > 0
                                ? "Outstanding Balance Due"
                                : "Settled in Full"}
                        </span>
                        <span className="text-base font-bold font-mono tabular-nums">
                            {formatCurrency(analytics.dueAmount)}
                        </span>
                    </div>
                </div>
            </section>

            {/* ------------------------------------------------------------- */}
            {/* Conditional Returns History                                   */}
            {/* ------------------------------------------------------------- */}
            {hasReturns && (
                <section className="bg-white border border-rose-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs print:shadow-none space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <RotateCcw
                                size={16}
                                aria-hidden="true"
                                className="text-rose-600"
                            />
                            Supplier Return History
                        </h2>
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 capitalize">
                                Status: {purchase.returnStatus || "partial"}
                            </span>
                            <span className="font-mono text-rose-700 tabular-nums">
                                Refund: {formatCurrency(purchase.refundAmount || 0)}
                            </span>
                        </div>
                    </div>

                    {analytics.warrantyClaims.length > 0 && (
                        <div className="divide-y divide-slate-100 border border-amber-200 rounded-xl overflow-hidden text-xs">
                            {analytics.warrantyClaims.map((wc, wIdx) => {
                                const takeBackHref = wc.productIdStr
                                    ? `/new-purchase?productId=${encodeURIComponent(wc.productIdStr)}${
                                          wc.supplierIdStr
                                              ? `&supplierId=${encodeURIComponent(wc.supplierIdStr)}`
                                              : ""
                                      }`
                                    : "/new-purchase";

                                return (
                                    <div
                                        key={`${wc._id || wc.returnNo || "wc"}-${wIdx}`}
                                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-50/30"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-semibold">
                                                    {wc.returnNo}
                                                </span>
                                                <span className="font-semibold text-slate-900">
                                                    {wc.variantTitle || "Standard"} × {wc.pendingQuantity || wc.quantity}
                                                </span>
                                                <ReturnStatusBadge
                                                    status={wc.status}
                                                    resolutionType={wc.supplierResolution?.resolutionType}
                                                />
                                            </div>
                                            <div className="text-slate-500">
                                                {formatDate(wc.returnDate || wc.createdAt)} •{" "}
                                                {wc.reason || "Pre-sale warranty claim"}
                                                {Number(wc.sendingCost) > 0
                                                    ? ` • Sending Cost: ${formatCurrency(wc.sendingCost)}`
                                                    : ""}
                                                {wc.supplierDispatch?.dispatchNo
                                                    ? ` • ${wc.supplierDispatch.dispatchNo}`
                                                    : ""}
                                            </div>
                                            {Array.isArray(wc.imeis) && wc.imeis.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-0.5">
                                                    {wc.imeis.map((im, imIdx) => (
                                                        <span
                                                            key={`${im.imei1 || im}-${imIdx}`}
                                                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600"
                                                        >
                                                            {im.imei1 || im}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                            {wc.status === "pending_supplier_return" && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSendSupplierTarget(wc)}
                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1 cursor-pointer print:hidden"
                                                >
                                                    <Send size={11} />
                                                    Send to Supplier
                                                </button>
                                            )}
                                            {wc.status === "sent_to_supplier" && (
                                                <div className="flex items-center gap-1.5 print:hidden">
                                                    <Link
                                                        href={takeBackHref}
                                                        className="btn btn-xs h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1"
                                                    >
                                                        <ShoppingCart size={11} />
                                                        Take Back
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSettleSupplierTarget(wc)}
                                                        className="btn btn-xs h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                    >
                                                        <RotateCcw size={11} />
                                                        Refund/Loss
                                                    </button>
                                                </div>
                                            )}
                                            <span className="font-mono font-bold text-slate-800 tabular-nums">
                                                {formatCurrency(
                                                    (Number(wc.unitPurchasePrice || wc.unitCostPrice) || 0) *
                                                        Math.max(1, Number(wc.quantity) || 1)
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {analytics.returns.length > 0 ? (
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                            {analytics.returns.map((ret, rIdx) => (
                                <div
                                    key={`${ret.returnId || "ret"}-${ret.variantId || ""}-${rIdx}`}
                                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40"
                                >
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            {ret.returnNo && (
                                                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[10px] font-semibold">
                                                    {ret.returnNo}
                                                </span>
                                            )}
                                            <span className="font-semibold text-slate-900">
                                                {ret.variantTitle || `Return #${rIdx + 1}`}
                                            </span>
                                        </div>
                                        <div className="text-slate-500">
                                            {formatDate(ret.date)} •{" "}
                                            {ret.reason || "Supplier return"}
                                            {ret.settlementMethod
                                                ? ` • ${ret.settlementMethod}`
                                                : ""}
                                        </div>
                                        {Array.isArray(ret.imeis) &&
                                            ret.imeis.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-0.5">
                                                    {ret.imeis.map((im, imIdx) => (
                                                        <span
                                                            key={`${im.imei1 || im}-${imIdx}`}
                                                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600"
                                                        >
                                                            {im.imei1 || im}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                    </div>
                                    <div className="font-mono font-bold text-rose-700 tabular-nums">
                                        {ret.quantity ? `${ret.quantity} pcs • ` : ""}
                                        {formatCurrency(ret.refundAmount || ret.returnAmount || ret.amount || 0)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : analytics.warrantyClaims.length === 0 ? (
                        <p className="text-xs text-slate-600">
                            Return status is marked as{" "}
                            <strong className="font-semibold">
                                {purchase.returnStatus}
                            </strong>
                            .
                        </p>
                    ) : null}
                </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* Quick Edit & Return to Supplier Modals (Wholesale Only)       */}
            {/* ------------------------------------------------------------- */}
            {!analytics.isExchange && (
                <>
                    <EditPurchaseModal
                        key={
                            isEditOpen
                                ? `${purchase._id}-${purchase.updatedAt || ""}`
                                : "closed"
                        }
                        purchase={purchase}
                        isOpen={isEditOpen}
                        onClose={() => setIsEditOpen(false)}
                        onUpdated={() => {
                            invalidatePurchaseQueries();
                            refetch();
                        }}
                    />
                    <ReturnToSupplierModal
                        key={
                            isReturnOpen
                                ? `ret-${purchase._id}-${purchase.updatedAt || ""}`
                                : "ret-closed"
                        }
                        isOpen={isReturnOpen}
                        defaultSupplierId={purchase.supplierId || null}
                        defaultPurchaseId={purchase._id}
                        onClose={() => setIsReturnOpen(false)}
                        onReturned={async () => {
                            invalidatePurchaseQueries();
                            await refetch();
                        }}
                    />
                    <PaySupplierDueModal
                        key={
                            isPayDueOpen
                                ? `pay-${purchase._id}-${purchase.updatedAt || ""}`
                                : "pay-closed"
                        }
                        isOpen={isPayDueOpen}
                        purchase={purchase}
                        onClose={() => setIsPayDueOpen(false)}
                        onPaid={async () => {
                            invalidatePurchaseQueries();
                            await refetch();
                        }}
                    />
                    <SendToSupplierModal
                        key={
                            sendSupplierTarget
                                ? `pur-send-${sendSupplierTarget._id || sendSupplierTarget.returnNo}`
                                : "pur-send-closed"
                        }
                        isOpen={Boolean(sendSupplierTarget)}
                        onClose={() => setSendSupplierTarget(null)}
                        initialRecord={sendSupplierTarget}
                        onSent={async () => {
                            invalidatePurchaseQueries();
                            await refetch();
                        }}
                    />
                    <SettleSupplierReturnModal
                        key={
                            settleSupplierTarget
                                ? `pur-settle-${settleSupplierTarget._id || settleSupplierTarget.returnNo}`
                                : "pur-settle-closed"
                        }
                        isOpen={Boolean(settleSupplierTarget)}
                        onClose={() => setSettleSupplierTarget(null)}
                        returnRecord={settleSupplierTarget}
                        onSettled={async () => {
                            invalidatePurchaseQueries();
                            await refetch();
                        }}
                    />
                </>
            )}
        </div>
    );
}
