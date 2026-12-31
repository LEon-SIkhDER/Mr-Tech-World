"use client";
import React, { useState, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import Link from 'next/link';
import Image from 'next/image';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import customizeImageWidth from '@/app/lib/customizeImageWidth';
import { ArrowLeft, Package, Boxes, Tag, Barcode, Layers, ShieldCheck, Printer, Edit, Plus, RotateCcw, Send, ShoppingCart, AlertCircle, Copy, Check, Search, DollarSign, Calendar, Truck, TrendingUp, CheckCircle2, Info, ExternalLink, Clock, X, Filter } from 'lucide-react';
import EditProductModal from '../EditProductModal';
import ReturnStatusBadge from '@/Components/Returns/ReturnStatusBadge';
import SendToSupplierModal from '@/Components/Modals/SendToSupplierModal';
import SettleSupplierReturnModal from '@/Components/Modals/SettleSupplierReturnModal';
import InfoTooltip from '@/Components/InfoTooltip';
import ProductQuickSearch from '@/Components/Product/ProductQuickSearch';

const ProductDetails = () => {
    const { id } = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const imeiSectionRef = useRef(null);

    // Local UI states
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [sendSupplierTarget, setSendSupplierTarget] = useState(null);
    const [settleSupplierTarget, setSettleSupplierTarget] = useState(null);
    const [selectedImageIndex, setSelectedImageIndex] = useState(0);
    const [selectedVariantFilter, setSelectedVariantFilter] = useState("all");
    const [imeiSearchQuery, setImeiSearchQuery] = useState("");
    const [copiedImei, setCopiedImei] = useState(null);

    // Fetch product details using the aggregated API endpoint
    const {
        data: product,
        isLoading,
        isError,
        refetch
    } = useQuery({
        queryKey: ["product-details", id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/product/${id}`);
            return data;
        },
        enabled: Boolean(id)
    });

    // Helper: Currency formatting (৳ Bangladeshi Taka)
    const fmt = (num) => {
        const val = Number(num) || 0;
        return `৳${val.toLocaleString()}`;
    };

    // Helper: Date formatting
    const formatDateSafe = (dateVal) => {
        if (!dateVal) return "—";
        try {
            return format(new Date(dateVal), "dd MMM yyyy");
        } catch {
            return String(dateVal);
        }
    };

    // Helper: Normalize images array from Cloudinary objects or plain strings
    const rawImages = product?.images;
    const imageList = useMemo(() => {
        if (!rawImages) return [];
        const raw = Array.isArray(rawImages) ? rawImages : [rawImages];
        return raw.map(img => {
            if (typeof img === 'object' && img?.url) return img.url;
            if (typeof img === 'string') return img;
            return null;
        }).filter(Boolean);
    }, [rawImages]);

    const activeMainImage = imageList[selectedImageIndex] || imageList[0] || null;

    // Helper: Filtered batches based on selected variant
    const allBatches = product?.allBatches;
    const filteredBatches = useMemo(() => {
        const batches = allBatches || [];
        if (selectedVariantFilter === "all") return batches;
        return batches.filter(b => b.variantTitle?.toLowerCase() === selectedVariantFilter.toLowerCase());
    }, [allBatches, selectedVariantFilter]);

    // Helper: Filtered active + damaged/returned IMEIs based on selected variant and search query
    const allImeis = product?.allImeisWithReturns || product?.allImeis;
    const filteredImeis = useMemo(() => {
        const imeis = allImeis || [];
        return imeis.filter(im => {
            const matchesVariant = selectedVariantFilter === "all" || im.variantTitle?.toLowerCase() === selectedVariantFilter.toLowerCase();
            const q = imeiSearchQuery.trim().toLowerCase();
            const matchesQuery = !q ||
                (im.imei1 && im.imei1.toLowerCase().includes(q)) ||
                (im.imei2 && im.imei2.toLowerCase().includes(q)) ||
                (im.variantBarcode && im.variantBarcode.toLowerCase().includes(q)) ||
                (im.variantTitle && im.variantTitle.toLowerCase().includes(q)) ||
                (im.status && im.status.toLowerCase().includes(q));
            return matchesVariant && matchesQuery;
        });
    }, [allImeis, selectedVariantFilter, imeiSearchQuery]);

    // Copy IMEI to clipboard with toast confirmation
    const handleCopyImei = (imeiStr) => {
        if (!imeiStr) return;
        navigator.clipboard.writeText(imeiStr);
        setCopiedImei(imeiStr);
        toast.success(`IMEI ${imeiStr} copied to clipboard!`, { id: "imei-copy" });
        setTimeout(() => setCopiedImei(null), 2000);
    };

    // When quick search selects the currently viewed product, highlight matching IMEI if applicable
    const handleMatchCurrentProduct = (rawQuery) => {
        const trimmed = (rawQuery || "").trim();
        const lower = trimmed.toLowerCase();
        const hasMatchingImei = Boolean(
            lower &&
            product?.hasImei &&
            Array.isArray(allImeis) &&
            allImeis.some(
                (im) =>
                    (im.imei1 && im.imei1.toLowerCase().includes(lower)) ||
                    (im.imei2 && im.imei2.toLowerCase().includes(lower)) ||
                    (im.variantBarcode && im.variantBarcode.toLowerCase().includes(lower))
            )
        );

        if (hasMatchingImei) {
            setSelectedVariantFilter("all");
            setImeiSearchQuery(trimmed);
            imeiSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            toast.success(`Filtered matching IMEI "${trimmed}" below`, { id: "quick-search-current" });
        } else {
            toast(`Already viewing "${product?.name || "this product"}"`, { id: "quick-search-current" });
        }
    };



    // ── LOADING SKELETON STATE ──
    if (isLoading) {
        return (
            <div className="p-4 sm:p-6 lg:p-8  space-y-6">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-200 animate-pulse" />
                    <div className="space-y-2">
                        <div className="w-48 h-6 bg-slate-200 rounded animate-pulse" />
                        <div className="w-72 h-4 bg-slate-200 rounded animate-pulse" />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map(n => (
                        <div key={n} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
                            <div className="w-24 h-4 bg-slate-200 rounded animate-pulse" />
                            <div className="w-32 h-7 bg-slate-200 rounded animate-pulse" />
                            <div className="w-20 h-3 bg-slate-200 rounded animate-pulse" />
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-200 h-96 animate-pulse" />
                    <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-200 h-96 animate-pulse" />
                </div>
            </div>
        );
    }

    // ── ERROR / NOT FOUND STATE ──
    if (isError || !product) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4 my-16">
                <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
                    <AlertCircle size={32} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Product Not Found</h2>
                <p className="text-sm text-slate-500">
                    We could not find the product details for ID: <span className="font-mono font-semibold">{id}</span>. It may have been removed or the ID is invalid.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/product")}
                        className="btn btn-sm bg-white border-slate-300 hover:bg-slate-100 text-slate-700 gap-2"
                    >
                        <ArrowLeft size={16} /> Back to Products
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none gap-2"
                    >
                        <RotateCcw size={16} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    const stock = Number(product.totalStock) || 0;
    const variantsList = Array.isArray(product.variants) ? product.variants : [];
    const isVariable = product.productType === "variable" || variantsList.length > 1;

    // Derive true base purchase price range per variant from FIFO batches
    const getVariantPurchasePriceInfo = (variant) => {
        const batches = Array.isArray(allBatches) ? allBatches : [];
        const vTitle = String(variant?.title || "Standard").trim().toLowerCase();
        const vId = variant?.variantId ? String(variant.variantId) : null;

        const matching = batches.filter((b) => {
            if (vId && b?.variantId && String(b.variantId) === vId) return true;
            const bTitle = String(b?.variantTitle || "Standard").trim().toLowerCase();
            return bTitle === vTitle;
        });

        const active = matching.filter((b) => (Number(b?.remainingQuantity) || 0) > 0);
        const source = active.length > 0 ? active : matching;
        const prices = source
            .map((b) => Number(b?.purchasePrice))
            .filter((p) => Number.isFinite(p) && p > 0);

        if (prices.length === 0) return null;
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return {
            min,
            max,
            formatted: min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`,
        };
    };

    return (
        <div className="p-2 sm:p-4 lg:p-5  space-y-6">

            {/* ── TOP UTILITY ROW: BREADCRUMBS & QUICK PRODUCT SWITCHER (Hidden when printing) ── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                    <Link href="/" className="hover:text-blue-600 transition-colors">Dashboard</Link>
                    <span>/</span>
                    <Link href="/product" className="hover:text-blue-600 transition-colors">Products</Link>
                    <span>/</span>
                    <span className="text-slate-700 font-semibold">{product.name}</span>
                </div>

                <ProductQuickSearch
                    currentProductId={product._id}
                    onMatchCurrentProduct={handleMatchCurrentProduct}
                />
            </div>

            {/* ── TOP TITLE & ACTION TOOLBAR (Hidden when printing) ── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 print:hidden">
                <div>
                    {/* Product Title & Badges */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                            {product.name}
                        </h1>

                        {/* Stock Badge */}
                        {stock > 10 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {stock} Units in Stock
                            </span>
                        ) : stock > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                {stock} Units Low Stock
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                Out of Stock
                            </span>
                        )}

                        {/* Product Type Badge */}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {isVariable ? `Variable Product (${variantsList.length} Variants)` : "Simple Product"}
                        </span>

                        {/* IMEI Tracking Badge */}
                        {product.hasImei && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                <ShieldCheck size={14} className="text-sky-600" />
                                IMEI Serial Tracking Active
                            </span>
                        )}

                        {/* Warranty Badge */}
                        {Number(product.warranty) > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck size={14} className="text-emerald-600" />
                                {product.warranty} {Number(product.warranty) === 1 ? "Month" : "Months"} Warranty
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                No Warranty
                            </span>
                        )}

                        {Number(product.pendingSupplierReturnQty) > 0 && (
                            <ReturnStatusBadge
                                status="pending_supplier_return"
                                count={Number(product.pendingSupplierReturnQty)}
                            />
                        )}

                        {Number(product.sentToSupplierQty) > 0 && (
                            <ReturnStatusBadge
                                status="sent_to_supplier"
                                count={Number(product.sentToSupplierQty)}
                            />
                        )}

                        {Number(product.damagedLossQty) > 0 && (
                            <ReturnStatusBadge
                                status="damaged_loss"
                                count={Number(product.damagedLossQty)}
                            />
                        )}
                    </div>

                    <p className="text-xs text-slate-500 mt-1">
                        Brand: <strong className="text-slate-800">{product.brand || "—"}</strong>
                        {" • "}Model: <strong className="text-slate-800">{product.model || "—"}</strong>
                        {" • "}Category: <strong className="text-slate-800">{product.categoryName || "Uncategorized"}</strong>
                        {" • "}Catalog ID: <span className="font-mono text-slate-600 font-semibold">{product._id}</span>
                    </p>
                </div>

                {/* Top Action Buttons */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Link
                        href="/product"
                        className="btn btn-sm bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 shadow-2xs gap-1.5"
                    >
                        <ArrowLeft size={15} /> All Products
                    </Link>

                    {product.isExchange === true ? (
                        <Link
                            href={product.exchangeNo ? `/all-exchange/${product.exchangeNo}/edit` : "/all-exchange"}
                            className="btn btn-sm bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 shadow-2xs gap-1.5"
                        >
                            <Edit size={15} /> Edit Exchange
                        </Link>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setIsEditOpen(true)}
                            className="btn btn-sm bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 shadow-2xs gap-1.5 cursor-pointer"
                        >
                            <Edit size={15} /> Edit
                        </button>
                    )}

                    {Number(product.pendingSupplierReturnQty) > 0 &&
                        Array.isArray(product.pendingSupplierReturns) &&
                        product.pendingSupplierReturns.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setSendSupplierTarget(product.pendingSupplierReturns)}
                                className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-xs gap-1.5 cursor-pointer"
                            >
                                <Send size={15} />
                                Send to Supplier ({product.pendingSupplierReturnQty})
                            </button>
                        )}

                    {Number(product.sentToSupplierQty) > 0 &&
                        Array.isArray(product.sentSupplierReturns) &&
                        product.sentSupplierReturns.length > 0 && (
                            <Link
                                href={`/new-purchase?productId=${product._id}${
                                    product.sentSupplierReturns[0]?.supplierIdStr
                                        ? `&supplierId=${encodeURIComponent(product.sentSupplierReturns[0].supplierIdStr)}`
                                        : ""
                                }`}
                                className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-xs gap-1.5"
                            >
                                <ShoppingCart size={15} />
                                Take Back ({product.sentToSupplierQty})
                            </Link>
                        )}

                    <Link
                        href={`/new-purchase?productId=${product._id}`}
                        className="btn btn-sm bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:ring-1 dark:ring-slate-700 text-white border-none shadow-xs gap-1.5"
                    >
                        <Plus size={15} /> New Purchase / Restock
                    </Link>
                </div>
            </div>

            {/* ── TOP 4 KEY METRIC CARDS ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Live Stock */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Live Inventory</p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-slate-900 tracking-tight">{stock} Units</span>
                            <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${stock > 0 ? "text-emerald-700 bg-emerald-50" : "text-rose-700 bg-rose-50"}`}>
                                {stock > 0 ? "In Stock" : "Depleted"}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                            {variantsList.length} {variantsList.length === 1 ? "Variant" : "Variants"} Active
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                        <Boxes size={20} />
                    </div>
                </div>

                {/* 2. Retail Selling Price */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Retail Selling Price</p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-slate-900 tracking-tight">
                                {product.retailPriceRange?.formatted && product.retailPriceRange.formatted !== "N/A"
                                    ? product.retailPriceRange.formatted
                                    : "—"}
                            </span>
                        </div>
                        <p className="text-[11px] text-blue-600 font-semibold mt-1">
                            MRP: {product.mrpRange?.formatted && product.mrpRange.formatted !== "N/A" ? product.mrpRange.formatted : "—"}
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Tag size={20} />
                    </div>
                </div>

                {/* 3. Inventory Valuation (Cost) */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Inventory Valuation (Cost)</p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-slate-900 tracking-tight">
                                {fmt(product.totalInventoryCost)}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-medium mt-1">
                            Cost Basis: {product.purchasePriceRange?.formatted && product.purchasePriceRange.formatted !== "N/A" ? product.purchasePriceRange.formatted : "—"}
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                        <DollarSign size={20} />
                    </div>
                </div>

                {/* 4. Projected Gross Profit */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                    <div>
                        <InfoTooltip text="Calculated using Retail Price (RP), not MRP: (Quantity × RP) − Total Cost.">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-fit">Projected Gross Profit</p>
                        </InfoTooltip>
                        <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-emerald-600 tracking-tight">
                                {fmt(product.projectedGrossProfit)}
                            </span>
                            <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                +{product.grossProfitMargin || 0}%
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                            Potential Revenue: {fmt(product.totalProjectedRevenue)}
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <TrendingUp size={20} />
                    </div>
                </div>
            </div>

            {/* ── MAIN 2-COLUMN SECTION ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                {/* ================= LEFT COLUMN: MEDIA & CATALOG PROFILE (4 COLS) ================= */}
                <div className="lg:col-span-4 space-y-5">

                    {/* Catalog Images Gallery Card */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Catalog Gallery</span>
                            <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                {imageList.length} {imageList.length === 1 ? "Image" : "Images"}
                            </span>
                        </div>

                        {/* Primary Image Preview Container */}
                        <div className="relative w-full h-80 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 flex items-center justify-center overflow-hidden group">
                            {activeMainImage ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={customizeImageWidth(activeMainImage, 800)}
                                    alt={product.name || "Product image"}
                                    className="max-h-full max-w-full object-contain filter drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                                    <Package size={48} strokeWidth={1.5} />
                                    <span className="text-xs">No image provided</span>
                                </div>
                            )}

                            {activeMainImage && (
                                <span className="absolute top-3 left-3 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
                                    {selectedImageIndex === 0 ? "Primary Thumbnail" : `Photo ${selectedImageIndex + 1}`}
                                </span>
                            )}
                        </div>

                        {/* Thumbnail Strip */}
                        {imageList.length > 1 && (
                            <div className="flex items-center gap-3 overflow-x-auto pb-1">
                                {imageList.map((imgUrl, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setSelectedImageIndex(idx)}
                                        className={`w-20 h-20 rounded-xl bg-slate-50 p-1.5 cursor-pointer shrink-0 transition-all flex items-center justify-center border-2 ${selectedImageIndex === idx ? "border-blue-600 shadow-xs" : "border-slate-200 hover:border-slate-300 opacity-80 hover:opacity-100"}`}
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={customizeImageWidth(imgUrl, 160)} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-contain" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Product Specifications Card */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100 flex items-center gap-2">
                            <Info size={15} className="text-blue-600" />
                            <span>Product Specifications</span>
                        </h2>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Brand</span>
                                <span className="font-extrabold text-slate-800 text-sm mt-0.5 block">{product.brand || "—"}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Model Number</span>
                                <span className="font-extrabold text-slate-800 text-sm mt-0.5 block font-mono">{product.model || "—"}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Category</span>
                                <span className="font-bold text-blue-700 text-xs mt-0.5 block">{product.categoryName || "Uncategorized"}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Inventory Type</span>
                                <span className="font-bold text-slate-800 text-xs mt-0.5 block">{isVariable ? "Variable Product" : "Simple Product"}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 col-span-2 flex items-center justify-between">
                                <div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Tracking Mode</span>
                                    <span className="font-bold text-slate-800 text-xs mt-0.5 flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full ${product.hasImei ? "bg-emerald-500" : "bg-slate-400"}`} />
                                        {product.hasImei ? "IMEI / Serialized Tracking" : "Standard Barcode Tracking"}
                                    </span>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${product.hasImei ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                                    {product.hasImei ? "Enabled" : "Disabled"}
                                </span>
                            </div>
                        </div>

                        {/* Description & Features */}
                        {product.description && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Description & Specs</span>
                                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 whitespace-pre-line">
                                    {product.description}
                                </p>
                            </div>
                        )}

                        {/* Configured Attributes Chips */}
                        {Array.isArray(product.variantAttributes) && product.variantAttributes.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Configured Variant Attributes</span>
                                <div className="space-y-1.5">
                                    {product.variantAttributes.map((attr, aIdx) => (
                                        <div key={aIdx} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 border border-slate-100">
                                            <span className="font-semibold text-slate-600">{attr.name}:</span>
                                            <div className="flex gap-1.5 flex-wrap justify-end">
                                                {(Array.isArray(attr.values) ? attr.values : []).map((val, vIdx) => (
                                                    <span key={vIdx} className="px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded text-[11px]">
                                                        {val}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Audit Timestamps */}
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 space-y-1">
                            <div className="flex justify-between">
                                <span>Catalog Created:</span>
                                <span className="font-medium text-slate-600">{formatDateSafe(product.createdAt)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Last Updated:</span>
                                <span className="font-medium text-slate-600">{formatDateSafe(product.updatedAt)}</span>
                            </div>
                        </div>
                    </div>

                </div>

                {/* ================= RIGHT COLUMN: VARIANTS, BATCHES & IMEIS (8 COLS) ================= */}
                <div className="lg:col-span-8 space-y-6">

                    {/* CARD 1: VARIANT INVENTORY & PRICING TABLE */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                                    <Layers size={16} />
                                </div>
                                <div>
                                    <h2 className="font-bold text-sm text-slate-900">Variant Inventory &amp; Pricing Matrix</h2>
                                    <p className="text-[11px] text-slate-400">Live stock counts, scannable barcodes, unit cost basis, and margins.</p>
                                </div>
                            </div>

                            {/* Variant Filter Pills */}
                            {variantsList.length > 1 && (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedVariantFilter("all")}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${selectedVariantFilter === "all" ? "bg-blue-600 text-white shadow-xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"}`}
                                    >
                                        All ({variantsList.length})
                                    </button>
                                    {variantsList.map((v, idx) => (
                                        <button
                                            key={v.variantId || idx}
                                            type="button"
                                            onClick={() => setSelectedVariantFilter(v.title || `Variant ${idx + 1}`)}
                                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${selectedVariantFilter.toLowerCase() === (v.title || "").toLowerCase() ? "bg-blue-600 text-white shadow-xs" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"}`}
                                        >
                                            {v.title || `Variant ${idx + 1}`}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Variants Table */}
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                        <th className="py-3 px-4 w-10 text-center">#</th>
                                        <th className="py-3 px-4">Variant / Combination</th>
                                        <th className="py-3 px-4">Barcode / UPC</th>
                                        <th className="py-3 px-4 text-center">Live Stock</th>
                                        <th className="py-3 px-4 text-right">Purchase / Net Cost</th>
                                        <th className="py-3 px-4 text-right">Retail Price</th>
                                        <th className="py-3 px-4 text-right">MRP</th>
                                        <th className="py-3 px-4 text-right">Gross Margin</th>
                                        <th className="py-3 px-4 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {variantsList.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} className="text-center py-8 text-xs text-slate-400">
                                                No variants configured for this product.
                                            </td>
                                        </tr>
                                    ) : (
                                        variantsList.map((v, index) => {
                                            const vStock = Number(v.quantity) || 0;
                                            const isSelected = selectedVariantFilter === "all" || selectedVariantFilter.toLowerCase() === (v.title || "").toLowerCase();
                                            const purchaseInfo = getVariantPurchasePriceInfo(v);
                                            const netCost = Number(v.avgCostPrice) || 0;

                                            return (
                                                <tr
                                                    key={v.variantId || index}
                                                    onClick={() => setSelectedVariantFilter(selectedVariantFilter.toLowerCase() === (v.title || "").toLowerCase() ? "all" : v.title)}
                                                    className={`hover:bg-slate-50/60 transition-colors cursor-pointer ${isSelected ? "bg-blue-50/20" : "opacity-60"}`}
                                                >
                                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">{index + 1}</td>
                                                    <td className="py-3.5 px-4">
                                                        <div>
                                                            <span className="font-bold text-slate-900 text-xs block">
                                                                {v.title || "Standard"}
                                                            </span>
                                                            {Array.isArray(v.combination) && v.combination.length > 0 && (
                                                                <span className="text-[10px] text-slate-400 font-medium">
                                                                    {v.combination.join(" • ")}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        {v.barcode ? (
                                                            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-slate-700 bg-slate-50 px-2 py-1 rounded-md border border-slate-200 w-fit">
                                                                <Barcode size={13} className="text-slate-400" />
                                                                <span>{v.barcode}</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center">
                                                        {vStock > 0 ? (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                {vStock} Units
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                                0 Units
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right">
                                                        {purchaseInfo ? (
                                                            <div className="whitespace-nowrap">
                                                                <span className="font-bold text-slate-800 block">
                                                                    {purchaseInfo.formatted}
                                                                </span>
                                                                {netCost > 0 && (
                                                                    <span className="text-[10px] text-slate-400 font-medium block">
                                                                        Net: {fmt(netCost)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : netCost > 0 ? (
                                                            <span className="font-semibold text-slate-600 whitespace-nowrap">
                                                                {fmt(netCost)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 text-sm">
                                                        {v.retailPrice ? fmt(v.retailPrice) : "—"}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-medium text-slate-400">
                                                        {v.mrp ? fmt(v.mrp) : "—"}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right">
                                                        {v.marginAmount ? (
                                                            <div>
                                                                <span className="font-extrabold text-emerald-600">+{fmt(v.marginAmount)}</span>
                                                                <span className="text-[10px] text-emerald-700 font-bold block">
                                                                    (+{v.marginPercentage}%)
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center">
                                                        <div className="flex flex-col items-center gap-1">
                                                            {vStock > 0 ? (
                                                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                                    Available
                                                                </span>
                                                            ) : (
                                                                <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                                    Out of Stock
                                                                </span>
                                                            )}
                                                            {Number(v.pendingSupplierReturnQty) > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        if (Array.isArray(v.pendingSupplierReturns) && v.pendingSupplierReturns.length > 0) {
                                                                            setSendSupplierTarget(v.pendingSupplierReturns);
                                                                        }
                                                                    }}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[10px] font-bold cursor-pointer"
                                                                >
                                                                    <Send size={10} />
                                                                    {v.pendingSupplierReturnQty} Pending Send
                                                                </button>
                                                            )}
                                                            {Number(v.sentToSupplierQty) > 0 && (
                                                                <Link
                                                                    href={`/new-purchase?productId=${product._id}${
                                                                        v.sentSupplierReturns?.[0]?.supplierIdStr
                                                                            ? `&supplierId=${encodeURIComponent(v.sentSupplierReturns[0].supplierIdStr)}`
                                                                            : ""
                                                                    }`}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border border-indigo-300 text-[10px] font-bold"
                                                                >
                                                                    <Truck size={10} />
                                                                    {v.sentToSupplierQty} Sent • Take Back
                                                                </Link>
                                                            )}
                                                            {Number(v.damagedLossQty) > 0 && (
                                                                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                                                    {v.damagedLossQty} Damaged Loss
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Table Footer */}
                        <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium px-4">
                            <span>
                                Total Catalog Stock: <strong className="text-slate-900 font-bold">{stock} Units</strong> across {variantsList.length} registered variant lines
                            </span>
                            <div className="flex items-center gap-2">
                                <Link
                                    href="/new-purchase"
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 text-xs inline-flex items-center gap-1"
                                >
                                    <Plus size={13} /> Add Stock via Purchase
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* CARD 2: PURCHASE INBOUND BATCHES (FIFO COST LEDGER) */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                                    <Truck size={16} />
                                </div>
                                <div>
                                    <h2 className="font-bold text-sm text-slate-900">Purchase Inbound Batches (FIFO Cost Ledger)</h2>
                                    <p className="text-[11px] text-slate-400">Exact supplier purchase orders, batch purchase prices, and active remaining units.</p>
                                </div>
                            </div>
                            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                                {filteredBatches.length} {filteredBatches.length === 1 ? "Batch Record" : "Batch Records"}
                            </span>
                        </div>

                        {/* Batches List */}
                        {filteredBatches.length === 0 ? (
                            <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                                No purchase batches found for the selected variant. Record a purchase in <strong>New Purchase</strong> to receive inventory.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {filteredBatches.map((batch, bIdx) => (
                                    <div
                                        key={batch.batchId || bIdx}
                                        className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                                    Invoice #{batch.invoiceNo || "N/A"}
                                                </span>
                                                {Number(batch.warranty) > 0 && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        <ShieldCheck size={11} />
                                                        {batch.warranty} Mo Warranty
                                                    </span>
                                                )}
                                                <span className="text-xs font-bold text-slate-800">
                                                    Supplier: {batch.supplierName || "Default / Direct Supplier"}
                                                </span>
                                                {batch.supplierPhone && (
                                                    <span className="text-[10px] text-slate-400 font-mono">
                                                        ({batch.supplierPhone})
                                                    </span>
                                                )}
                                            </div>

                                            <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap">
                                                <span>Variant: <strong className="text-slate-800 font-bold">{batch.variantTitle || "Standard"}</strong></span>
                                                <span>&bull;</span>
                                                <span>Received: <strong>{batch.receivedQuantity} Units</strong></span>
                                                <span>&bull;</span>
                                                <span>Remaining: <strong className="text-emerald-700 font-bold">{batch.remainingQuantity} Units</strong></span>
                                                <span>&bull;</span>
                                                <span>Purchase Date: <strong>{formatDateSafe(batch.purchaseDate)}</strong></span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4 text-right shrink-0">
                                            <div>
                                                <span className="text-[10px] text-slate-400 font-bold uppercase block">Purchase Unit Cost</span>
                                                <span className="text-sm font-extrabold text-slate-900">{fmt(batch.purchasePrice)}</span>
                                                {Number(batch.extraUnitCost) > 0 && (
                                                    <span className="text-[11px] font-semibold text-amber-700 block">
                                                        +{fmt(batch.extraUnitCost)} extra/pc
                                                    </span>
                                                )}
                                            </div>
                                            <div className="pl-4 border-l border-slate-200">
                                                <span className="text-[10px] text-slate-400 font-bold uppercase block">Remaining Valuation</span>
                                                <span className="text-sm font-extrabold text-blue-600">{fmt(batch.totalCostValue)}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* CARD 3: ACTIVE SERIAL / IMEI REGISTER (READY FOR POS SCANNER) */}
                    {product.hasImei && (
                        <div ref={imeiSectionRef} className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs shrink-0">
                                        <Barcode size={16} />
                                    </div>
                                    <div>
                                        <h2 className="font-bold text-sm text-slate-900">Active IMEI / Serial Number Register</h2>
                                        <p className="text-[11px] text-slate-400">Scannable IMEIs currently present in stock. Ready for Point of Sale checkout.</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    {/* IMEI Search input */}
                                    <div className="relative w-48 sm:w-60">
                                        <input
                                            type="text"
                                            value={imeiSearchQuery}
                                            onChange={(e) => setImeiSearchQuery(e.target.value)}
                                            placeholder="Search IMEI..."
                                            className="input input-xs h-8 pl-8 pr-6 text-xs bg-slate-50 border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none w-full"
                                        />
                                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        {imeiSearchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => setImeiSearchQuery("")}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                            >
                                                <X size={12} />
                                            </button>
                                        )}
                                    </div>

                                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                                        {filteredImeis.length} Active IMEIs
                                    </span>
                                </div>
                            </div>

                            {/* IMEIs Grid */}
                            {filteredImeis.length === 0 ? (
                                <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                                    {imeiSearchQuery
                                        ? `No active IMEIs matched your search "${imeiSearchQuery}".`
                                        : "No active IMEIs currently in stock for this product."}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                                    {filteredImeis.map((im, imIdx) => {
                                        const isAvailable = !im.status || im.status === "available";
                                        const isPendingReturn = im.status === "pending_supplier_return";
                                        const isSentToSupplier = im.status === "sent_to_supplier";
                                        const isDamagedLoss = im.status === "damaged_loss";

                                        return (
                                            <div
                                                key={`${im.imei1}-${im.status || "avail"}-${imIdx}`}
                                                className={`p-3.5 rounded-xl border transition-all space-y-2 ${
                                                    isPendingReturn
                                                        ? "border-amber-300 bg-amber-50/50 hover:bg-amber-50"
                                                        : isSentToSupplier
                                                          ? "border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50"
                                                          : isDamagedLoss
                                                            ? "border-rose-200 bg-rose-50/40"
                                                            : "border-slate-200/90 bg-slate-50/70 hover:bg-white hover:border-blue-300"
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                                                        {im.variantTitle || "Standard"}
                                                    </span>
                                                    {isAvailable ? (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Available
                                                        </span>
                                                    ) : (
                                                        <ReturnStatusBadge
                                                            status={im.status}
                                                            resolutionType={im.supplierResolution?.resolutionType}
                                                        />
                                                    )}
                                                </div>

                                                <div>
                                                    <span className="text-[10px] text-slate-400 font-bold uppercase block">
                                                        Primary IMEI-1
                                                    </span>
                                                    <div className="flex items-center justify-between mt-0.5">
                                                        <span className="font-mono text-sm font-bold text-slate-900 tracking-wider">
                                                            {im.imei1 || "—"}
                                                        </span>
                                                        {im.imei1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyImei(im.imei1)}
                                                                className="text-slate-400 hover:text-blue-600 transition-colors p-1 cursor-pointer"
                                                                title="Copy IMEI-1"
                                                            >
                                                                {copiedImei === im.imei1 ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {im.imei2 && (
                                                    <div className="pt-1 border-t border-slate-200">
                                                        <span className="text-[10px] text-slate-400 font-bold uppercase block">
                                                            Secondary IMEI-2
                                                        </span>
                                                        <div className="flex items-center justify-between mt-0.5">
                                                            <span className="font-mono text-xs font-semibold text-slate-700 tracking-wider">
                                                                {im.imei2}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyImei(im.imei2)}
                                                                className="text-slate-400 hover:text-blue-600 transition-colors p-1 cursor-pointer"
                                                                title="Copy IMEI-2"
                                                            >
                                                                {copiedImei === im.imei2 ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-200 flex items-center justify-between gap-2">
                                                    <span>
                                                        {im.variantBarcode ? (
                                                            <>Barcode: <strong className="font-mono text-slate-600">{im.variantBarcode}</strong></>
                                                        ) : (
                                                            im.supplierName || ""
                                                        )}
                                                        {Number(im.sendingCost) > 0 && (
                                                            <span className="ml-1.5 text-amber-800 font-semibold">
                                                                • Sending: ৳{Number(im.sendingCost).toLocaleString()}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {isAvailable ? (
                                                        <span className="text-emerald-600 font-semibold">POS Ready</span>
                                                    ) : isPendingReturn && im.returnRecord ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSendSupplierTarget(im.returnRecord)}
                                                            className="btn btn-xs h-6 min-h-0 px-2.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white border-none text-[10px] font-bold gap-1 cursor-pointer"
                                                        >
                                                            <Send size={10} /> Send to Supplier
                                                        </button>
                                                    ) : isSentToSupplier && im.returnRecord ? (
                                                        <div className="flex items-center gap-1">
                                                            <Link
                                                                href={`/new-purchase?productId=${product._id}${
                                                                    im.supplierIdStr
                                                                        ? `&supplierId=${encodeURIComponent(im.supplierIdStr)}`
                                                                        : ""
                                                                }`}
                                                                className="btn btn-xs h-6 min-h-0 px-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white border-none text-[10px] font-bold gap-1"
                                                            >
                                                                <ShoppingCart size={10} /> Take Back
                                                            </Link>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSettleSupplierTarget(im.returnRecord)}
                                                                className="btn btn-xs h-6 min-h-0 px-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white border-none text-[10px] font-bold cursor-pointer"
                                                            >
                                                                Refund/Loss
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-slate-400">{im.returnNo || ""}</span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* CARD 4: BARCODE-LEVEL DAMAGED & RETURNED UNITS (FOR NON-IMEI PRODUCTS) */}
                    {Array.isArray(product.barcodeReturnItems) && product.barcodeReturnItems.length > 0 && (
                        <div className="bg-white rounded-2xl border border-amber-200/90 shadow-2xs p-5 space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                                        <RotateCcw size={16} />
                                    </div>
                                    <div>
                                        <h2 className="font-bold text-sm text-slate-900">
                                            Damaged &amp; Returned Units (Barcode Tracked)
                                        </h2>
                                        <p className="text-[11px] text-slate-500">
                                            Per-barcode damage status and pending supplier return actions
                                        </p>
                                    </div>
                                </div>
                                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                                    {product.barcodeReturnItems.length} Records
                                </span>
                            </div>

                            <div className="space-y-2.5">
                                {product.barcodeReturnItems.map((br) => (
                                    <div
                                        key={br.returnRecordId}
                                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                                            br.status === "pending_supplier_return"
                                                ? "bg-amber-50/50 border-amber-300"
                                                : "bg-slate-50/60 border-slate-200"
                                        }`}
                                    >
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono font-bold text-slate-900">
                                                    {br.returnNo}
                                                </span>
                                                <span className="font-semibold text-slate-700">
                                                    {br.variantTitle} × {br.quantity}
                                                </span>
                                                {br.barcode && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px]">
                                                        <Barcode size={11} /> {br.barcode}
                                                    </span>
                                                )}
                                                <ReturnStatusBadge
                                                    status={br.status}
                                                    resolutionType={br.supplierResolution?.resolutionType}
                                                />
                                            </div>
                                            <p className="text-[11px] text-slate-500">
                                                Supplier: <strong>{br.supplierName || "Default"}</strong>
                                                {br.unitPurchasePrice > 0 ? ` • Buy Cost: ${fmt(br.unitPurchasePrice)}/pc` : ""}
                                                {Number(br.sendingCost) > 0 ? ` • Sending Cost: ${fmt(br.sendingCost)}` : ""}
                                                {br.reason ? ` • Reason: ${br.reason}` : ""}
                                            </p>
                                        </div>

                                        {br.status === "pending_supplier_return" && br.returnRecord && (
                                            <button
                                                type="button"
                                                onClick={() => setSendSupplierTarget(br.returnRecord)}
                                                className="btn btn-xs h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white border-none font-semibold gap-1 cursor-pointer self-end sm:self-center shrink-0"
                                            >
                                                <Send size={12} /> Send to Supplier
                                            </button>
                                        )}

                                        {br.status === "sent_to_supplier" && br.returnRecord && (
                                            <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                                <Link
                                                    href={`/new-purchase?productId=${product._id}${
                                                        br.supplierIdStr
                                                            ? `&supplierId=${encodeURIComponent(br.supplierIdStr)}`
                                                            : ""
                                                    }`}
                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white border-none font-semibold gap-1"
                                                >
                                                    <ShoppingCart size={12} /> Take Back
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => setSettleSupplierTarget(br.returnRecord)}
                                                    className="btn btn-xs h-7 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1 cursor-pointer"
                                                >
                                                    <RotateCcw size={12} /> Refund / Loss
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                </div>

            </div>

            <SendToSupplierModal
                key={
                    sendSupplierTarget
                        ? Array.isArray(sendSupplierTarget)
                            ? `pdet-send-multi-${sendSupplierTarget[0]?._id}`
                            : `pdet-send-single-${sendSupplierTarget._id}`
                        : "pdet-send-closed"
                }
                isOpen={Boolean(sendSupplierTarget)}
                onClose={() => setSendSupplierTarget(null)}
                initialRecord={Array.isArray(sendSupplierTarget) ? null : sendSupplierTarget}
                initialRecords={Array.isArray(sendSupplierTarget) ? sendSupplierTarget : null}
                onSent={() => refetch()}
            />

            <SettleSupplierReturnModal
                key={
                    settleSupplierTarget
                        ? Array.isArray(settleSupplierTarget)
                            ? `pdet-multi-${settleSupplierTarget[0]?._id}`
                            : `pdet-single-${settleSupplierTarget._id}`
                        : "pdet-closed"
                }
                isOpen={Boolean(settleSupplierTarget)}
                onClose={() => setSettleSupplierTarget(null)}
                returnRecord={Array.isArray(settleSupplierTarget) ? null : settleSupplierTarget}
                returnRecords={Array.isArray(settleSupplierTarget) ? settleSupplierTarget : null}
                onSettled={() => refetch()}
            />

            <EditProductModal
                key={isEditOpen ? (product?._id || "open") : "closed"}
                product={product}
                isOpen={isEditOpen}
                onClose={() => setIsEditOpen(false)}
                onUpdated={async () => {
                    queryClient.invalidateQueries({ queryKey: ["products"] });
                    queryClient.invalidateQueries({ queryKey: ["product-details"] });
                    queryClient.invalidateQueries({ queryKey: ["productsName"] });
                    queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
                    queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
                    await refetch();
                }}
            />

        </div>
    );
};

export default ProductDetails;
