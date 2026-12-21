"use client";
import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { format } from "date-fns";
import toast from "react-hot-toast";
import {
    AlertCircle,
    Barcode,
    Building2,
    CheckSquare,
    FileText,
    Loader2,
    Package,
    RotateCcw,
    Search,
    Smartphone,
    Square,
    X,
} from "lucide-react";
import customizeImageWidth from "@/app/lib/customizeImageWidth";

const SETTLEMENT_METHODS = [
    "Cash",
    "Bank Transfer",
    "bKash",
    "Nagad",
    "Rocket",
    "Supplier Credit",
];

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `৳${num.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    try {
        const dt = new Date(dateStr);
        if (Number.isNaN(dt.getTime())) return String(dateStr);
        return format(dt, "dd MMM yyyy");
    } catch {
        return String(dateStr);
    }
};

const getPurchaseLabel = (invoiceNo, purchaseId) =>
    invoiceNo
        ? `#${invoiceNo}`
        : `PO-${String(purchaseId || "").slice(-6).toUpperCase()}`;

export default function ReturnToSupplierModal({
    isOpen,
    onClose,
    onReturned,
    defaultSupplierId = null,
    defaultPurchaseId = null,
}) {
    const initialSupplierId = defaultSupplierId ? String(defaultSupplierId) : "";
    const initialPurchaseId = defaultPurchaseId ? String(defaultPurchaseId) : "";

    const [selectedSupplierId, setSelectedSupplierId] = useState(initialSupplierId);
    const [purchaseFilter, setPurchaseFilter] = useState(initialPurchaseId || "all");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedImeiMap, setSelectedImeiMap] = useState({});
    const [selectedQtyMap, setSelectedQtyMap] = useState({});
    const [returnDate, setReturnDate] = useState(() =>
        new Date().toLocaleDateString("en-CA")
    );
    const [settlementMethod, setSettlementMethod] = useState("Cash");
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, submitting, onClose]);

    const { data: suppliers = [], isLoading: suppliersLoading } = useQuery({
        queryKey: ["suppliers-for-purchase-return"],
        queryFn: async () => {
            const { data } = await axios.get("http://localhost:5000/suppliers");
            return Array.isArray(data) ? data : [];
        },
        enabled: isOpen,
    });

    const useFocusedPurchaseParam = Boolean(
        initialPurchaseId &&
            (!selectedSupplierId || selectedSupplierId === initialSupplierId)
    );

    const {
        data: returnableData,
        isLoading: returnableLoading,
        isError: returnableError,
        error: returnableErrObj,
        refetch: refetchReturnable,
    } = useQuery({
        queryKey: [
            "returnable-purchases",
            selectedSupplierId || "",
            useFocusedPurchaseParam ? initialPurchaseId : "",
        ],
        queryFn: async () => {
            const params = {};
            if (selectedSupplierId) params.supplierId = selectedSupplierId;
            if (useFocusedPurchaseParam) params.purchaseId = initialPurchaseId;
            const { data } = await axios.get(
                "http://localhost:5000/purchases/returnable",
                { params }
            );
            return data;
        },
        enabled: isOpen && Boolean(selectedSupplierId || useFocusedPurchaseParam),
    });

    const effectiveSupplierId =
        selectedSupplierId ||
        (returnableData?.supplier?._id
            ? String(returnableData.supplier._id)
            : "");

    const selectableRows = useMemo(() => {
        const items = Array.isArray(returnableData?.items)
            ? returnableData.items
            : [];
        const rows = [];

        for (const item of items) {
            const variantKey = item.variantId || item.variantTitle || "std";
            if (
                item.hasImei &&
                Array.isArray(item.availableImeis) &&
                item.availableImeis.length > 0
            ) {
                for (const im of item.availableImeis) {
                    rows.push({
                        kind: "imei",
                        rowKey: `${item.purchaseId}::${variantKey}::${item.batchId || ""}::${im.imei1}`,
                        item,
                        imei: im,
                    });
                }
            } else if (!item.hasImei && item.returnableQty > 0) {
                rows.push({
                    kind: "qty",
                    rowKey: `${item.purchaseId}::${variantKey}::${item.batchId || ""}`,
                    item,
                });
            }
        }
        return rows;
    }, [returnableData]);

    const visibleRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return selectableRows.filter((row) => {
            if (
                purchaseFilter !== "all" &&
                row.item.purchaseId !== purchaseFilter
            ) {
                return false;
            }
            if (!q) return true;
            const poLabel = getPurchaseLabel(
                row.item.invoiceNo,
                row.item.purchaseId
            );
            const hay = `${row.item.productName || ""} ${row.item.variantTitle || ""} ${row.item.invoiceNo || ""} ${poLabel} ${row.item.barcode || ""} ${row.imei?.imei1 || ""} ${row.imei?.imei2 || ""}`.toLowerCase();
            return hay.includes(q);
        });
    }, [selectableRows, purchaseFilter, searchQuery]);

    const isRowSelected = (row) => {
        if (row.kind === "imei") {
            return Boolean(selectedImeiMap[row.rowKey]);
        }
        return (Number(selectedQtyMap[row.rowKey]) || 0) > 0;
    };

    const allVisibleSelected =
        visibleRows.length > 0 && visibleRows.every(isRowSelected);

    const selectionSummary = useMemo(() => {
        const purchaseTotals = new Map();
        let selectedUnits = 0;
        let totalReturnValue = 0;

        for (const row of selectableRows) {
            let qty = 0;
            if (row.kind === "imei") {
                if (selectedImeiMap[row.rowKey]) qty = 1;
            } else {
                qty = Math.min(
                    row.item.returnableQty,
                    Math.max(0, Number(selectedQtyMap[row.rowKey]) || 0)
                );
            }

            if (qty <= 0) continue;

            const lineVal = roundMoney(qty * (Number(row.item.unitCost) || 0));
            selectedUnits += qty;
            totalReturnValue = roundMoney(totalReturnValue + lineVal);

            const prev = purchaseTotals.get(row.item.purchaseId) || {
                due: Number(row.item.purchaseDueAmount) || 0,
                returnVal: 0,
            };
            prev.returnVal = roundMoney(prev.returnVal + lineVal);
            purchaseTotals.set(row.item.purchaseId, prev);
        }

        let totalDueAdjusted = 0;
        let totalCashRefunded = 0;
        for (const entry of purchaseTotals.values()) {
            const dueAdj = roundMoney(Math.min(entry.due, entry.returnVal));
            const cashRef = roundMoney(Math.max(0, entry.returnVal - dueAdj));
            totalDueAdjusted = roundMoney(totalDueAdjusted + dueAdj);
            totalCashRefunded = roundMoney(totalCashRefunded + cashRef);
        }

        return {
            selectedUnits,
            selectedPurchaseCount: purchaseTotals.size,
            totalReturnValue,
            totalDueAdjusted,
            totalCashRefunded,
        };
    }, [selectableRows, selectedImeiMap, selectedQtyMap]);

    if (!isOpen || typeof document === "undefined") return null;

    const handleSupplierChange = (nextSupId) => {
        if (nextSupId === "__legacy__") return;
        setSelectedSupplierId(nextSupId);
        setPurchaseFilter("all");
        setSearchQuery("");
        setSelectedImeiMap({});
        setSelectedQtyMap({});
    };

    const toggleRow = (row) => {
        if (row.kind === "imei") {
            setSelectedImeiMap((prev) => ({
                ...prev,
                [row.rowKey]: !prev[row.rowKey],
            }));
            return;
        }
        setSelectedQtyMap((prev) => {
            const current = Number(prev[row.rowKey]) || 0;
            return {
                ...prev,
                [row.rowKey]: current > 0 ? 0 : 1,
            };
        });
    };

    const handleQtyChange = (rowKey, rawVal, maxQty) => {
        const parsed = parseInt(rawVal, 10);
        const clamped = Number.isNaN(parsed)
            ? 0
            : Math.min(maxQty, Math.max(0, parsed));
        setSelectedQtyMap((prev) => ({
            ...prev,
            [rowKey]: clamped,
        }));
    };

    const handleToggleSelectAllVisible = () => {
        if (visibleRows.length === 0) return;
        const nextImei = { ...selectedImeiMap };
        const nextQty = { ...selectedQtyMap };

        if (allVisibleSelected) {
            for (const row of visibleRows) {
                if (row.kind === "imei") {
                    delete nextImei[row.rowKey];
                } else {
                    delete nextQty[row.rowKey];
                }
            }
        } else {
            for (const row of visibleRows) {
                if (row.kind === "imei") {
                    nextImei[row.rowKey] = true;
                } else if ((Number(nextQty[row.rowKey]) || 0) <= 0) {
                    nextQty[row.rowKey] = row.item.returnableQty;
                }
            }
        }

        setSelectedImeiMap(nextImei);
        setSelectedQtyMap(nextQty);
    };

    const handleClearAllSelections = () => {
        setSelectedImeiMap({});
        setSelectedQtyMap({});
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting || selectionSummary.selectedUnits <= 0) return;

        const groupedImeiItems = new Map();
        const qtyItems = [];

        for (const row of selectableRows) {
            if (row.kind === "imei") {
                if (!selectedImeiMap[row.rowKey]) continue;
                const groupKey = `${row.item.purchaseId}::${row.item.variantId || row.item.variantTitle}::${row.item.batchId || ""}`;
                const existing = groupedImeiItems.get(groupKey) || {
                    purchaseId: row.item.purchaseId,
                    variantId: row.item.variantId,
                    variantTitle: row.item.variantTitle,
                    barcode: row.item.barcode,
                    batchId: row.item.batchId,
                    imeis: [],
                };
                existing.imeis.push(row.imei.imei1);
                groupedImeiItems.set(groupKey, existing);
            } else {
                const qty = Math.min(
                    row.item.returnableQty,
                    Math.max(0, Number(selectedQtyMap[row.rowKey]) || 0)
                );
                if (qty <= 0) continue;
                qtyItems.push({
                    purchaseId: row.item.purchaseId,
                    variantId: row.item.variantId,
                    variantTitle: row.item.variantTitle,
                    barcode: row.item.barcode,
                    batchId: row.item.batchId,
                    quantity: qty,
                });
            }
        }

        const payloadItems = [
            ...Array.from(groupedImeiItems.values()),
            ...qtyItems,
        ];

        if (payloadItems.length === 0) {
            toast.error("Please select at least one item to return.");
            return;
        }

        try {
            setSubmitting(true);
            const { data } = await axios.post(
                "http://localhost:5000/purchase-returns",
                {
                    supplierId: effectiveSupplierId || undefined,
                    returnDate,
                    settlementMethod,
                    reason: reason.trim(),
                    items: payloadItems,
                }
            );
            const retNo = data?.purchaseReturn?.returnNo || "";
            toast.success(
                retNo
                    ? `Return ${retNo} processed successfully`
                    : "Supplier return processed successfully"
            );
            await onReturned?.(data);
            onClose?.();
        } catch (err) {
            toast.error(
                err?.response?.data?.message ||
                    "Failed to process supplier return"
            );
        } finally {
            setSubmitting(false);
        }
    };

    const returnablePurchases = Array.isArray(returnableData?.purchases)
        ? returnableData.purchases
        : [];
    const showSupplierNotice =
        Boolean(initialPurchaseId) &&
        (returnablePurchases.length > 1 ||
            (returnablePurchases.length > 0 &&
                !returnablePurchases.some((p) => p._id === initialPurchaseId)));

    return createPortal(
        <div
            onClick={(e) => {
                if (e.target === e.currentTarget && !submitting) onClose?.();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="return-modal-title"
        >
            <form
                onSubmit={handleSubmit}
                className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
            >
                {/* Sticky Header */}
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                            <RotateCcw size={18} aria-hidden="true" />
                        </div>
                        <div>
                            <h2
                                id="return-modal-title"
                                className="text-base sm:text-lg font-bold text-slate-900"
                            >
                                Return to Supplier
                            </h2>
                            <p className="text-xs text-slate-500">
                                Select unsold units or IMEIs across one or multiple
                                purchases from the same supplier.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => !submitting && onClose?.()}
                        disabled={submitting}
                        aria-label="Close return modal"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* Controls Bar: Supplier, Purchase Scope, Search, Select All */}
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        {/* Supplier Dropdown */}
                        <div className="md:col-span-4">
                            <label
                                htmlFor="return-supplier-select"
                                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                Supplier / Vendor
                            </label>
                            <div className="relative">
                                <Building2
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                />
                                <select
                                    id="return-supplier-select"
                                    value={
                                        effectiveSupplierId ||
                                        (returnableData?.supplier?.name
                                            ? "__legacy__"
                                            : "")
                                    }
                                    onChange={(e) =>
                                        handleSupplierChange(e.target.value)
                                    }
                                    disabled={suppliersLoading || submitting}
                                    className="select select-sm w-full bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
                                >
                                    <option value="">
                                        {suppliersLoading
                                            ? "Loading suppliers..."
                                            : "Select a supplier..."}
                                    </option>
                                    {suppliers.map((sup) => (
                                        <option key={sup._id} value={sup._id}>
                                            {sup.name}
                                            {sup.phone ? ` (${sup.phone})` : ""}
                                        </option>
                                    ))}
                                    {!effectiveSupplierId &&
                                        returnableData?.supplier?.name && (
                                            <option value="__legacy__">
                                                {returnableData.supplier.name}
                                            </option>
                                        )}
                                </select>
                            </div>
                        </div>

                        {/* Purchase Scope Filter */}
                        <div className="md:col-span-3">
                            <label
                                htmlFor="return-purchase-filter"
                                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                Purchase Filter
                            </label>
                            <div className="relative">
                                <FileText
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                />
                                <select
                                    id="return-purchase-filter"
                                    value={purchaseFilter}
                                    onChange={(e) =>
                                        setPurchaseFilter(e.target.value)
                                    }
                                    disabled={
                                        !effectiveSupplierId &&
                                        !useFocusedPurchaseParam
                                    }
                                    className="select select-sm w-full bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
                                >
                                    <option value="all">
                                        All Supplier Purchases (
                                        {returnablePurchases.length})
                                    </option>
                                    {returnablePurchases.map((p) => (
                                        <option key={p._id} value={p._id}>
                                            {/* {getPurchaseLabel(p.invoiceNo, p._id)}{" "}
                                            — */}
                                             {p.productName} ({p.returnableUnits}
                                            )
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Search by Product, IMEI, Barcode */}
                        <div className="md:col-span-5">
                            <label
                                htmlFor="return-item-search"
                                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                Search Product, IMEI, or Barcode
                            </label>
                            <div className="relative">
                                <Search
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    id="return-item-search"
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search product name, IMEI, barcode, or PO..."
                                    className="w-full pl-8 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery("")}
                                        aria-label="Clear search"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                        <X size={13} aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Quick Scope Pills & Select All Toolbar */}
                    {(effectiveSupplierId || useFocusedPurchaseParam) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-2">
                                {showSupplierNotice && (
                                    <div className="inline-flex items-center rounded-lg bg-white border border-slate-200 p-0.5 text-[11px] font-semibold">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPurchaseFilter(
                                                    initialPurchaseId
                                                )
                                            }
                                            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                                purchaseFilter ===
                                                initialPurchaseId
                                                    ? "bg-indigo-600 text-white"
                                                    : "text-slate-600 hover:text-slate-900"
                                            }`}
                                        >
                                            This Purchase Only
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPurchaseFilter("all")
                                            }
                                            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                                                purchaseFilter === "all"
                                                    ? "bg-indigo-600 text-white"
                                                    : "text-slate-600 hover:text-slate-900"
                                            }`}
                                        >
                                            All From Supplier (
                                            {returnablePurchases.length})
                                        </button>
                                    </div>
                                )}
                                <span className="text-xs text-slate-500 font-mono tabular-nums">
                                    Showing {visibleRows.length} of{" "}
                                    {selectableRows.length} returnable{" "}
                                    {selectableRows.length === 1
                                        ? "entry"
                                        : "entries"}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {selectionSummary.selectedUnits > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleClearAllSelections}
                                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 bg-white transition-colors cursor-pointer"
                                    >
                                        Clear Selected (
                                        {selectionSummary.selectedUnits})
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handleToggleSelectAllVisible}
                                    disabled={visibleRows.length === 0}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {allVisibleSelected ? (
                                        <CheckSquare
                                            size={14}
                                            aria-hidden="true"
                                            className="text-indigo-600"
                                        />
                                    ) : (
                                        <Square
                                            size={14}
                                            aria-hidden="true"
                                            className="text-slate-400"
                                        />
                                    )}
                                    {allVisibleSelected
                                        ? "Deselect Visible"
                                        : `Select All (${visibleRows.length})`}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Scrollable Item Selection Area */}
                <div className="flex-1 overflow-y-auto min-h-[240px] bg-white">
                    {!effectiveSupplierId && !useFocusedPurchaseParam ? (
                        <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-8 space-y-2">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                                <Building2 size={22} aria-hidden="true" />
                            </div>
                            <p className="text-sm font-semibold text-slate-800">
                                Select a Supplier to Begin
                            </p>
                            <p className="text-xs text-slate-500 max-w-sm">
                                Choose a supplier above to load all unsold items
                                and IMEIs eligible for return.
                            </p>
                        </div>
                    ) : returnableLoading ? (
                        <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 gap-2 text-slate-500 text-xs">
                            <Loader2
                                size={22}
                                aria-hidden="true"
                                className="animate-spin text-indigo-600"
                            />
                            <span>Loading returnable inventory...</span>
                        </div>
                    ) : returnableError ? (
                        <div
                            role="alert"
                            className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center space-y-3"
                        >
                            <AlertCircle
                                size={24}
                                aria-hidden="true"
                                className="text-rose-500"
                            />
                            <p className="text-xs text-rose-700 max-w-md">
                                {returnableErrObj?.response?.data?.message ||
                                    "Could not load returnable items."}
                            </p>
                            <button
                                type="button"
                                onClick={() => refetchReturnable()}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                            >
                                Retry
                            </button>
                        </div>
                    ) : visibleRows.length === 0 ? (
                        <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-8 space-y-2">
                            <Package
                                size={26}
                                aria-hidden="true"
                                className="text-slate-300"
                            />
                            <p className="text-sm font-semibold text-slate-700">
                                {selectableRows.length === 0
                                    ? "No returnable stock left for this supplier"
                                    : purchaseFilter !== "all" && !searchQuery
                                      ? "No unsold returnable items left on this purchase"
                                      : "No items match your current filter"}
                            </p>
                            {selectableRows.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery("");
                                        setPurchaseFilter("all");
                                    }}
                                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                                >
                                    {purchaseFilter !== "all" && !searchQuery
                                        ? `View all ${returnablePurchases.length} returnable purchases from this supplier`
                                        : "Reset filters"}
                                </button>
                            )}
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                                <tr>
                                    <th className="py-2.5 pl-5 pr-2 w-10">
                                        <input
                                            type="checkbox"
                                            checked={allVisibleSelected}
                                            onChange={
                                                handleToggleSelectAllVisible
                                            }
                                            aria-label="Select all visible returnable items"
                                            className="checkbox checkbox-xs checkbox-primary rounded"
                                        />
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        Product &amp; Variant
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        Purchase / Date
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        IMEI / Barcode
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold text-right">
                                        Unit Cost
                                    </th>
                                    <th className="py-2.5 pl-3 pr-5 font-semibold text-right">
                                        Return Qty
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {visibleRows.map((row) => {
                                    const checked = isRowSelected(row);
                                    const qtyVal =
                                        row.kind === "imei"
                                            ? checked
                                                ? 1
                                                : 0
                                            : Number(
                                                  selectedQtyMap[row.rowKey]
                                              ) || 0;

                                    return (
                                        <tr
                                            key={row.rowKey}
                                            onClick={() => toggleRow(row)}
                                            className={`transition-colors cursor-pointer ${
                                                checked
                                                    ? "bg-rose-50/50 hover:bg-rose-50/80"
                                                    : "hover:bg-slate-50"
                                            }`}
                                        >
                                            <td
                                                className="py-3 pl-5 pr-2 align-middle"
                                                onClick={(e) =>
                                                    e.stopPropagation()
                                                }
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() =>
                                                        toggleRow(row)
                                                    }
                                                    aria-label={`Select ${row.item.productName} ${row.item.variantTitle}${row.imei ? ` IMEI ${row.imei.imei1}` : ""}`}
                                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                                />
                                            </td>
                                            <td className="py-3 px-3 align-middle">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                                        {row.item.productImage ? (
                                                            /* eslint-disable-next-line @next/next/no-img-element */
                                                            <img
                                                                src={customizeImageWidth(
                                                                    row.item
                                                                        .productImage,
                                                                    80
                                                                )}
                                                                alt={
                                                                    row.item
                                                                        .productName
                                                                }
                                                                className="w-full h-full object-contain p-0.5"
                                                            />
                                                        ) : (
                                                            <Package
                                                                size={15}
                                                                aria-hidden="true"
                                                                className="text-slate-300"
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-900 truncate max-w-[230px]">
                                                            {
                                                                row.item
                                                                    .productName
                                                            }
                                                        </div>
                                                        <div className="text-[11px] text-slate-500">
                                                            {
                                                                row.item
                                                                    .variantTitle
                                                            }
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3 px-3 align-middle whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {getPurchaseLabel(
                                                            row.item.invoiceNo,
                                                            row.item.purchaseId
                                                        )}
                                                    </span>
                                                    {row.item
                                                        .isFocusedPurchase && (
                                                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                                                            Current
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                                                    {formatDate(
                                                        row.item.purchaseDate
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-3 align-middle">
                                                {row.kind === "imei" ? (
                                                    <div className="space-y-0.5">
                                                        <div className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                                                            <Smartphone
                                                                size={12}
                                                                aria-hidden="true"
                                                                className="text-indigo-500"
                                                            />
                                                            {row.imei.imei1}
                                                        </div>
                                                        {row.imei.imei2 && (
                                                            <div className="text-[10px] font-mono text-slate-400 pl-4">
                                                                SIM2:{" "}
                                                                {row.imei.imei2}
                                                            </div>
                                                        )}
                                                        {row.item.barcode && (
                                                            <div className="text-[10px] font-mono text-slate-400">
                                                                Bar:{" "}
                                                                {
                                                                    row.item
                                                                        .barcode
                                                                }
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : row.item.barcode ? (
                                                    <div className="inline-flex items-center gap-1 font-mono text-slate-700">
                                                        <Barcode
                                                            size={12}
                                                            aria-hidden="true"
                                                            className="text-slate-400"
                                                        />
                                                        {row.item.barcode}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400">
                                                        No barcode
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3 px-3 align-middle text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                                {formatCurrency(
                                                    row.item.unitCost
                                                )}
                                            </td>
                                            <td
                                                className="py-3 pl-3 pr-5 align-middle text-right whitespace-nowrap"
                                                onClick={(e) =>
                                                    e.stopPropagation()
                                                }
                                            >
                                                {row.kind === "imei" ? (
                                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-semibold tabular-nums">
                                                        1 pc
                                                    </span>
                                                ) : (
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={
                                                                row.item
                                                                    .returnableQty
                                                            }
                                                            value={qtyVal}
                                                            onChange={(e) =>
                                                                handleQtyChange(
                                                                    row.rowKey,
                                                                    e.target
                                                                        .value,
                                                                    row.item
                                                                        .returnableQty
                                                                )
                                                            }
                                                            aria-label={`Return quantity for ${row.item.productName} ${row.item.variantTitle}`}
                                                            className="w-16 px-2 py-1 text-right text-xs font-mono font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                                        />
                                                        <span className="text-[11px] text-slate-400 font-mono">
                                                            /{" "}
                                                            {
                                                                row.item
                                                                    .returnableQty
                                                            }
                                                        </span>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Sticky Footer: Settlement Details & Submit */}
                <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/90 space-y-3 shrink-0">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label
                                htmlFor="return-date-input"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                                Return Date
                            </label>
                            <input
                                id="return-date-input"
                                type="date"
                                value={returnDate}
                                onChange={(e) => setReturnDate(e.target.value)}
                                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label
                                htmlFor="return-settlement-select"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                                Refund / Settlement Method
                            </label>
                            <select
                                id="return-settlement-select"
                                value={settlementMethod}
                                onChange={(e) =>
                                    setSettlementMethod(e.target.value)
                                }
                                className="select select-sm w-full bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
                            >
                                {SETTLEMENT_METHODS.map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label
                                htmlFor="return-reason-input"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                                Reason / Note (Optional)
                            </label>
                            <input
                                id="return-reason-input"
                                type="text"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="e.g. Defective display, wrong variant..."
                                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="font-semibold text-slate-800 font-mono tabular-nums">
                                {selectionSummary.selectedUnits}{" "}
                                {selectionSummary.selectedUnits === 1
                                    ? "unit"
                                    : "units"}{" "}
                                across {selectionSummary.selectedPurchaseCount}{" "}
                                {selectionSummary.selectedPurchaseCount === 1
                                    ? "purchase"
                                    : "purchases"}
                            </span>
                            <span className="text-slate-300 hidden sm:inline">
                                |
                            </span>
                            <span className="text-slate-600 font-mono tabular-nums">
                                Total Value:{" "}
                                <strong className="text-slate-900">
                                    {formatCurrency(
                                        selectionSummary.totalReturnValue
                                    )}
                                </strong>
                            </span>
                            {selectionSummary.totalDueAdjusted > 0 && (
                                <span className="text-amber-700 font-semibold font-mono tabular-nums">
                                    Due Adjusted:{" "}
                                    {formatCurrency(
                                        selectionSummary.totalDueAdjusted
                                    )}
                                </span>
                            )}
                            {selectionSummary.totalCashRefunded > 0 && (
                                <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                                    Refund:{" "}
                                    {formatCurrency(
                                        selectionSummary.totalCashRefunded
                                    )}
                                </span>
                            )}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => !submitting && onClose?.()}
                                disabled={submitting}
                                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    submitting ||
                                    selectionSummary.selectedUnits <= 0
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2
                                            size={14}
                                            aria-hidden="true"
                                            className="animate-spin"
                                        />
                                        Processing...
                                    </>
                                ) : (
                                    <>
                                        <RotateCcw
                                            size={14}
                                            aria-hidden="true"
                                        />
                                        Confirm Return
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </form>
        </div>,
        document.body
    );
}
