"use client";
import React, { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { getDhakaDateStr } from "@/utils/dhakaDate";
import {
    AlertCircle,
    Barcode,
    Building2,
    CheckSquare,
    ChevronDown,
    ChevronUp,
    FileText,
    Loader2,
    Minus,
    Package,
    Plus,
    QrCode,
    RotateCcw,
    Search,
    Send,
    Smartphone,
    Square,
    Truck,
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

function TriStateCheckbox({ checked, indeterminate, onChange, ariaLabel }) {
    const inputRef = useRef(null);

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.indeterminate = Boolean(indeterminate);
        }
    }, [indeterminate]);

    return (
        <input
            ref={inputRef}
            type="checkbox"
            checked={checked}
            onChange={onChange}
            aria-label={ariaLabel}
            className="checkbox checkbox-xs checkbox-primary rounded cursor-pointer"
        />
    );
}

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

    const [scannerEnabled, setScannerEnabled] = useState(false);
    const [scanModeOverride, setScanModeOverride] = useState(null);
    const [scanInput, setScanInput] = useState("");
    const [scanFeedback, setScanFeedback] = useState(null);
    const scanInputRef = useRef(null);

    const [expandedRows, setExpandedRows] = useState({});
    const [selectedImeisByRow, setSelectedImeisByRow] = useState({});
    const [selectedQtyByRow, setSelectedQtyByRow] = useState({});

    const [returnDate, setReturnDate] = useState(() => getDhakaDateStr());
    const [returnMode, setReturnMode] = useState("immediate"); // 'immediate' (legacy default) | 'warranty_claim'
    const [dispatchNow, setDispatchNow] = useState(false);
    const [totalSendingCost, setTotalSendingCost] = useState("");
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
            const { data } = await axiosInstance.get("/suppliers");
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
            const { data } = await axiosInstance.get(
                "/purchases/returnable",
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

    const variantRows = useMemo(() => {
        const items = Array.isArray(returnableData?.items)
            ? returnableData.items
            : [];
        const rows = [];

        items.forEach((item, idx) => {
            const availableImeis = Array.isArray(item.availableImeis)
                ? item.availableImeis
                : [];
            const availableCount = item.hasImei
                ? availableImeis.length
                : Number(item.returnableQty) || 0;

            if (availableCount <= 0) return;

            const variantKey = item.variantId || item.variantTitle || "std";
            rows.push({
                ...item,
                availableImeis,
                availableCount,
                rowKey: `${item.purchaseId}::${variantKey}::${item.batchId || ""}::${idx}`,
            });
        });

        return rows;
    }, [returnableData]);

    const hasAnyImei = useMemo(
        () => variantRows.some((r) => r.hasImei),
        [variantRows]
    );

    const effectiveScanMode = scanModeOverride || (hasAnyImei ? "imei" : "barcode");

    const getSelectedCount = (row) => {
        if (row.hasImei) {
            return (selectedImeisByRow[row.rowKey] || []).length;
        }
        return Math.min(
            row.availableCount,
            Math.max(0, Number(selectedQtyByRow[row.rowKey]) || 0)
        );
    };

    const visibleRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return variantRows.filter((row) => {
            if (
                purchaseFilter !== "all" &&
                row.purchaseId !== purchaseFilter
            ) {
                return false;
            }
            if (!q) return true;
            const poLabel = getPurchaseLabel(row.invoiceNo, row.purchaseId);
            const imeiMatch =
                row.hasImei &&
                row.availableImeis.some(
                    (im) =>
                        im.imei1.toLowerCase().includes(q) ||
                        (im.imei2 && im.imei2.toLowerCase().includes(q))
                );
            const textMatch = `${row.productName || ""} ${row.variantTitle || ""} ${row.invoiceNo || ""} ${poLabel} ${row.barcode || ""}`
                .toLowerCase()
                .includes(q);
            return imeiMatch || textMatch;
        });
    }, [variantRows, purchaseFilter, searchQuery]);

    const allVisibleSelected =
        visibleRows.length > 0 &&
        visibleRows.every((r) => getSelectedCount(r) === r.availableCount);

    const someVisibleSelected =
        !allVisibleSelected &&
        visibleRows.some((r) => getSelectedCount(r) > 0);

    const selectionSummary = useMemo(() => {
        const purchaseTotals = new Map();
        let selectedUnits = 0;
        let totalReturnValue = 0;

        for (const row of variantRows) {
            const qty = row.hasImei
                ? (selectedImeisByRow[row.rowKey] || []).length
                : Math.min(
                      row.availableCount,
                      Math.max(0, Number(selectedQtyByRow[row.rowKey]) || 0)
                  );

            if (qty <= 0) continue;

            const lineVal = roundMoney(qty * (Number(row.unitCost) || 0));
            selectedUnits += qty;
            totalReturnValue = roundMoney(totalReturnValue + lineVal);

            const prev = purchaseTotals.get(row.purchaseId) || {
                due: Number(row.purchaseDueAmount) || 0,
                returnVal: 0,
            };
            prev.returnVal = roundMoney(prev.returnVal + lineVal);
            purchaseTotals.set(row.purchaseId, prev);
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
    }, [variantRows, selectedImeisByRow, selectedQtyByRow]);

    if (!isOpen || typeof document === "undefined") return null;

    const focusScanBox = () => {
        if (typeof window !== "undefined") {
            window.requestAnimationFrame(() => {
                scanInputRef.current?.focus();
            });
        }
    };

    const handleSupplierChange = (nextSupId) => {
        if (nextSupId === "__legacy__") return;
        setSelectedSupplierId(nextSupId);
        setPurchaseFilter("all");
        setSearchQuery("");
        setScanModeOverride(null);
        setScanFeedback(null);
        setExpandedRows({});
        setSelectedImeisByRow({});
        setSelectedQtyByRow({});
    };

    const toggleVariantRowSelection = (row) => {
        const selectedCount = getSelectedCount(row);
        const shouldSelectAll = selectedCount < row.availableCount;

        if (row.hasImei) {
            setSelectedImeisByRow((prev) => ({
                ...prev,
                [row.rowKey]: shouldSelectAll
                    ? row.availableImeis.map((im) => im.imei1)
                    : [],
            }));
        } else {
            setSelectedQtyByRow((prev) => ({
                ...prev,
                [row.rowKey]: shouldSelectAll ? row.availableCount : 0,
            }));
        }
    };

    const toggleExpandRow = (rowKey) => {
        setExpandedRows((prev) => ({
            ...prev,
            [rowKey]: !prev[rowKey],
        }));
    };

    const toggleSingleImei = (rowKey, imei1) => {
        setSelectedImeisByRow((prev) => {
            const existing = prev[rowKey] || [];
            const exists = existing.includes(imei1);
            return {
                ...prev,
                [rowKey]: exists
                    ? existing.filter((x) => x !== imei1)
                    : [...existing, imei1],
            };
        });
    };

    const handleQtyChange = (rowKey, rawVal, maxQty) => {
        const parsed = parseInt(rawVal, 10);
        const clamped = Number.isNaN(parsed)
            ? 0
            : Math.min(maxQty, Math.max(0, parsed));
        setSelectedQtyByRow((prev) => ({
            ...prev,
            [rowKey]: clamped,
        }));
    };

    const handleToggleSelectAllVisible = () => {
        if (visibleRows.length === 0) return;
        const nextImeis = { ...selectedImeisByRow };
        const nextQty = { ...selectedQtyByRow };

        if (allVisibleSelected) {
            for (const row of visibleRows) {
                if (row.hasImei) {
                    delete nextImeis[row.rowKey];
                } else {
                    delete nextQty[row.rowKey];
                }
            }
        } else {
            for (const row of visibleRows) {
                if (row.hasImei) {
                    nextImeis[row.rowKey] = row.availableImeis.map(
                        (im) => im.imei1
                    );
                } else {
                    nextQty[row.rowKey] = row.availableCount;
                }
            }
        }

        setSelectedImeisByRow(nextImeis);
        setSelectedQtyByRow(nextQty);
    };

    const handleClearAllSelections = () => {
        setSelectedImeisByRow({});
        setSelectedQtyByRow({});
    };

    const handleScan = (rawCode) => {
        const code = String(rawCode || "").trim();
        if (!code) return;

        const codeLower = code.toLowerCase();

        if (effectiveScanMode === "imei") {
            let matchedRow = null;
            let matchedImei = null;

            for (const row of variantRows) {
                if (!row.hasImei) continue;
                const found = row.availableImeis.find(
                    (im) =>
                        im.imei1.toLowerCase() === codeLower ||
                        (im.imei2 && im.imei2.toLowerCase() === codeLower)
                );
                if (found) {
                    matchedRow = row;
                    matchedImei = found;
                    break;
                }
            }

            if (!matchedRow || !matchedImei) {
                setScanFeedback({
                    type: "error",
                    message: `IMEI "${code}" not found in returnable stock for this supplier.`,
                });
                focusScanBox();
                return;
            }

            if (
                purchaseFilter !== "all" &&
                matchedRow.purchaseId !== purchaseFilter
            ) {
                setPurchaseFilter("all");
            }

            const currentList = selectedImeisByRow[matchedRow.rowKey] || [];
            if (currentList.includes(matchedImei.imei1)) {
                setScanFeedback({
                    type: "warning",
                    message: `IMEI ${matchedImei.imei1} is already selected.`,
                });
            } else {
                setSelectedImeisByRow((prev) => ({
                    ...prev,
                    [matchedRow.rowKey]: [
                        ...(prev[matchedRow.rowKey] || []),
                        matchedImei.imei1,
                    ],
                }));
                if (matchedRow.availableImeis.length > 1) {
                    setExpandedRows((prev) => ({
                        ...prev,
                        [matchedRow.rowKey]: true,
                    }));
                }
                setScanFeedback({
                    type: "success",
                    message: `Added ${matchedRow.productName} (${matchedRow.variantTitle}) — IMEI ${matchedImei.imei1}`,
                });
            }
        } else {
            const matches = variantRows.filter(
                (r) => String(r.barcode || "").trim().toLowerCase() === codeLower
            );

            if (matches.length === 0) {
                setScanFeedback({
                    type: "error",
                    message: `Barcode "${code}" not found in returnable stock for this supplier.`,
                });
                focusScanBox();
                return;
            }

            if (matches.length > 1) {
                setPurchaseFilter("all");
                setSearchQuery(code);
                const nextExp = { ...expandedRows };
                for (const m of matches) {
                    if (m.hasImei && m.availableImeis.length > 1) {
                        nextExp[m.rowKey] = true;
                    }
                }
                setExpandedRows(nextExp);
                setScanFeedback({
                    type: "warning",
                    message: `Barcode ${code} matches ${matches.length} purchases/variants — filtered below. Please pick or scan the exact item.`,
                });
                setScanInput("");
                focusScanBox();
                return;
            }

            const target = matches[0];
            if (
                purchaseFilter !== "all" &&
                target.purchaseId !== purchaseFilter
            ) {
                setPurchaseFilter("all");
            }

            if (!target.hasImei) {
                const cur = getSelectedCount(target);
                if (cur >= target.availableCount) {
                    setScanFeedback({
                        type: "warning",
                        message: `Maximum returnable qty (${target.availableCount}) already reached for ${target.productName}.`,
                    });
                } else {
                    setSelectedQtyByRow((prev) => ({
                        ...prev,
                        [target.rowKey]: cur + 1,
                    }));
                    setScanFeedback({
                        type: "success",
                        message: `Added +1 ${target.productName} (${target.variantTitle}) — ${cur + 1}/${target.availableCount}`,
                    });
                }
            } else if (target.availableImeis.length === 1) {
                const onlyImei = target.availableImeis[0].imei1;
                const currentList = selectedImeisByRow[target.rowKey] || [];
                if (currentList.includes(onlyImei)) {
                    setScanFeedback({
                        type: "warning",
                        message: `${target.productName} (IMEI ${onlyImei}) is already selected.`,
                    });
                } else {
                    setSelectedImeisByRow((prev) => ({
                        ...prev,
                        [target.rowKey]: [...currentList, onlyImei],
                    }));
                    setScanFeedback({
                        type: "success",
                        message: `Uniquely matched 1-unit IMEI ${onlyImei} for ${target.productName}.`,
                    });
                }
            } else {
                setSearchQuery(target.barcode);
                setExpandedRows((prev) => ({
                    ...prev,
                    [target.rowKey]: true,
                }));
                setScanFeedback({
                    type: "warning",
                    message: `Barcode ${target.barcode} has ${target.availableImeis.length} unsold IMEIs — expanded below. Scan or tick the exact IMEI(s).`,
                });
            }
        }

        setScanInput("");
        focusScanBox();
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting || selectionSummary.selectedUnits <= 0) return;

        const payloadItems = [];
        for (const row of variantRows) {
            if (row.hasImei) {
                const imeis = selectedImeisByRow[row.rowKey] || [];
                if (imeis.length === 0) continue;
                payloadItems.push({
                    purchaseId: row.purchaseId,
                    variantId: row.variantId,
                    variantTitle: row.variantTitle,
                    barcode: row.barcode,
                    batchId: row.batchId,
                    imeis,
                });
            } else {
                const qty = Math.min(
                    row.availableCount,
                    Math.max(0, Number(selectedQtyByRow[row.rowKey]) || 0)
                );
                if (qty <= 0) continue;
                payloadItems.push({
                    purchaseId: row.purchaseId,
                    variantId: row.variantId,
                    variantTitle: row.variantTitle,
                    barcode: row.barcode,
                    batchId: row.batchId,
                    quantity: qty,
                });
            }
        }

        if (payloadItems.length === 0) {
            toast.error("Please select at least one item to return.");
            return;
        }

        const parsedSendingCost =
            returnMode === "warranty_claim" && dispatchNow && totalSendingCost !== ""
                ? Math.round(Math.max(0, Number(totalSendingCost) || 0))
                : 0;

        try {
            setSubmitting(true);
            const { data } = await axiosInstance.post(
                "/purchase-returns",
                {
                    supplierId: effectiveSupplierId || undefined,
                    returnDate,
                    returnMode,
                    ...(returnMode === "warranty_claim"
                        ? {
                              dispatchNow,
                              sentDate: returnDate,
                              totalSendingCost: parsedSendingCost,
                          }
                        : {
                              settlementMethod,
                          }),
                    reason: reason.trim(),
                    items: payloadItems,
                }
            );
            const retNo =
                data?.purchaseReturn?.returnNo ||
                data?.returnRecords?.[0]?.returnNo ||
                "";
            toast.success(
                data?.message ||
                    (retNo
                        ? `Return ${retNo} processed successfully`
                        : "Supplier return processed successfully")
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
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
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
                                Select unsold units or scan IMEIs/Barcodes across
                                one or multiple purchases.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <label
                            htmlFor="return-scanner-toggle"
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer select-none"
                        >
                            <input
                                id="return-scanner-toggle"
                                type="checkbox"
                                checked={scannerEnabled}
                                onChange={(e) => {
                                    const next = e.target.checked;
                                    setScannerEnabled(next);
                                    setScanFeedback(null);
                                    if (next) focusScanBox();
                                }}
                                className="checkbox checkbox-xs checkbox-primary rounded"
                            />
                            <QrCode
                                size={14}
                                aria-hidden="true"
                                className="text-blue-600"
                            />
                            <span className="text-xs font-semibold text-slate-700">
                                Add via Scanner
                            </span>
                        </label>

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
                </div>

                {/* Controls Bar */}
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        {/* Supplier Dropdown */}
                        <div className="md:col-span-4">
                            <label
                                htmlFor="return-supplier-select"
                                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                <Building2 size={12} aria-hidden="true" />
                                Supplier / Vendor
                            </label>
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
                                className="select select-sm w-full h-8 bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500"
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

                        {/* Purchase Scope Filter */}
                        <div className="md:col-span-3">
                            <label
                                htmlFor="return-purchase-filter"
                                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                <FileText size={12} aria-hidden="true" />
                                Purchase Filter
                            </label>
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
                                className="select select-sm w-full h-8 bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                            >
                                <option value="all">
                                    All Supplier Purchases (
                                    {returnablePurchases.length})
                                </option>
                                {returnablePurchases.map((p) => (
                                    <option key={p._id} value={p._id}>
                                        {getPurchaseLabel(p.invoiceNo, p._id)} —{" "}
                                        {p.productName} ({p.returnableUnits})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Search Input */}
                        <div className="md:col-span-5">
                            <label
                                htmlFor="return-item-search"
                                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                            >
                                <Search size={12} aria-hidden="true" />
                                Search Product, IMEI, or Barcode
                            </label>
                            <div className="relative">
                                <Search
                                    size={14}
                                    aria-hidden="true"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                />
                                <input
                                    id="return-item-search"
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    placeholder="Search product name, IMEI, barcode, or PO..."
                                    className="input input-sm w-full h-8 pl-8 pr-8 text-xs bg-white border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500"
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

                    {/* Scanner / QR Input Bar */}
                    {scannerEnabled && (
                        <div className="rounded-xl border border-blue-200/80 bg-white p-3 space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                <div className="flex items-center gap-3 shrink-0">
                                    <span className="text-xs font-bold text-slate-700">
                                        Scan Mode:
                                    </span>
                                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="return-scan-mode"
                                            value="imei"
                                            checked={
                                                effectiveScanMode === "imei"
                                            }
                                            onChange={() => {
                                                setScanModeOverride("imei");
                                                setScanFeedback(null);
                                                focusScanBox();
                                            }}
                                            className="radio radio-xs radio-primary"
                                        />
                                        <span>IMEI</span>
                                    </label>
                                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="return-scan-mode"
                                            value="barcode"
                                            checked={
                                                effectiveScanMode === "barcode"
                                            }
                                            onChange={() => {
                                                setScanModeOverride("barcode");
                                                setScanFeedback(null);
                                                focusScanBox();
                                            }}
                                            className="radio radio-xs radio-primary"
                                        />
                                        <span>Barcode</span>
                                    </label>
                                </div>

                                <div className="flex-1 flex items-center gap-2">
                                    <input
                                        ref={scanInputRef}
                                        id="return-scan-input"
                                        type="text"
                                        value={scanInput}
                                        onChange={(e) =>
                                            setScanInput(e.target.value)
                                        }
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleScan(scanInput);
                                            }
                                        }}
                                        disabled={
                                            variantRows.length === 0 ||
                                            returnableLoading
                                        }
                                        placeholder={
                                            effectiveScanMode === "imei"
                                                ? "Scan or type IMEI and press Enter..."
                                                : "Scan or type Product Barcode and press Enter..."
                                        }
                                        aria-label="Scanner input for IMEI or barcode"
                                        className="input input-sm flex-1 h-8 px-3 font-mono text-xs bg-slate-50 border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500 focus:bg-white disabled:opacity-50"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleScan(scanInput)}
                                        disabled={
                                            !scanInput.trim() ||
                                            variantRows.length === 0
                                        }
                                        className="h-8 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                                    >
                                        Scan / Add
                                    </button>
                                </div>
                            </div>

                            {scanFeedback && (
                                <div
                                    role="status"
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                        scanFeedback.type === "success"
                                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                            : scanFeedback.type === "warning"
                                              ? "bg-amber-50 border-amber-200 text-amber-800"
                                              : "bg-rose-50 border-rose-200 text-rose-800"
                                    }`}
                                >
                                    {scanFeedback.message}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Quick Scope Pills & Select All Toolbar */}
                    {(effectiveSupplierId || useFocusedPurchaseParam) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
                                                    ? "bg-blue-600 text-white"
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
                                                    ? "bg-blue-600 text-white"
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
                                    {variantRows.length}{" "}
                                    {variantRows.length === 1
                                        ? "variant"
                                        : "variants"}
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
                                            className="text-blue-600"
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

                {/* Scrollable 1-Row-Per-Variant Selection Area */}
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
                                className="animate-spin text-blue-600"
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
                                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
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
                                {variantRows.length === 0
                                    ? "No returnable stock left for this supplier"
                                    : purchaseFilter !== "all" && !searchQuery
                                      ? "No unsold returnable items left on this purchase"
                                      : "No items match your current filter"}
                            </p>
                            {variantRows.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery("");
                                        setPurchaseFilter("all");
                                    }}
                                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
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
                                        <TriStateCheckbox
                                            checked={allVisibleSelected}
                                            indeterminate={someVisibleSelected}
                                            onChange={
                                                handleToggleSelectAllVisible
                                            }
                                            ariaLabel="Select all visible returnable items"
                                        />
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        Product &amp; Variant
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        Purchase / Date
                                    </th>
                                    <th className="py-2.5 px-3 font-semibold">
                                        Barcode &amp; IMEI Pool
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
                                    const selectedCount = getSelectedCount(row);
                                    const isFull =
                                        selectedCount === row.availableCount;
                                    const isPartial =
                                        selectedCount > 0 && !isFull;
                                    const qLower = searchQuery
                                        .trim()
                                        .toLowerCase();
                                    const imeiMatchedBySearch =
                                        Boolean(qLower) &&
                                        row.hasImei &&
                                        row.availableImeis.some(
                                            (im) =>
                                                im.imei1
                                                    .toLowerCase()
                                                    .includes(qLower) ||
                                                (im.imei2 &&
                                                    im.imei2
                                                        .toLowerCase()
                                                        .includes(qLower))
                                        );
                                    const isMultiImei =
                                        row.hasImei &&
                                        row.availableImeis.length > 1;
                                    const isExpanded =
                                        isMultiImei &&
                                        (Boolean(expandedRows[row.rowKey]) ||
                                            imeiMatchedBySearch);

                                    const selectedImeiSet = new Set(
                                        selectedImeisByRow[row.rowKey] || []
                                    );
                                    const shownImeis = imeiMatchedBySearch
                                        ? row.availableImeis.filter(
                                              (im) =>
                                                  im.imei1
                                                      .toLowerCase()
                                                      .includes(qLower) ||
                                                  (im.imei2 &&
                                                      im.imei2
                                                          .toLowerCase()
                                                          .includes(qLower))
                                          )
                                        : row.availableImeis;

                                    return (
                                        <React.Fragment key={row.rowKey}>
                                            <tr
                                                onClick={() =>
                                                    isMultiImei
                                                        ? toggleExpandRow(
                                                              row.rowKey
                                                          )
                                                        : toggleVariantRowSelection(
                                                              row
                                                          )
                                                }
                                                className={`transition-colors cursor-pointer ${
                                                    selectedCount > 0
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
                                                    <TriStateCheckbox
                                                        checked={isFull}
                                                        indeterminate={
                                                            isPartial
                                                        }
                                                        onChange={() =>
                                                            toggleVariantRowSelection(
                                                                row
                                                            )
                                                        }
                                                        ariaLabel={`Select ${row.productName} ${row.variantTitle}`}
                                                    />
                                                </td>

                                                <td className="py-3 px-3 align-middle">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                                            {row.productImage ? (
                                                                /* eslint-disable-next-line @next/next/no-img-element */
                                                                <img
                                                                    src={customizeImageWidth(
                                                                        row.productImage,
                                                                        80
                                                                    )}
                                                                    alt={
                                                                        row.productName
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
                                                                    row.productName
                                                                }
                                                            </div>
                                                            <div className="text-[11px] text-slate-500">
                                                                {
                                                                    row.variantTitle
                                                                }
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="py-3 px-3 align-middle whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-mono font-semibold text-slate-800">
                                                            {getPurchaseLabel(
                                                                row.invoiceNo,
                                                                row.purchaseId
                                                            )}
                                                        </span>
                                                        {row.isFocusedPurchase && (
                                                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                                                Current
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                                                        {formatDate(
                                                            row.purchaseDate
                                                        )}
                                                        {row.purchaseDueAmount >
                                                            0 && (
                                                            <span className="text-amber-700 font-semibold ml-1.5">
                                                                • Due{" "}
                                                                {formatCurrency(
                                                                    row.purchaseDueAmount
                                                                )}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                <td
                                                    className="py-3 px-3 align-middle"
                                                    onClick={(e) => {
                                                        if (isMultiImei)
                                                            e.stopPropagation();
                                                    }}
                                                >
                                                    {!row.hasImei ? (
                                                        row.barcode ? (
                                                            <div className="inline-flex items-center gap-1 font-mono text-slate-700">
                                                                <Barcode
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-slate-400"
                                                                />
                                                                {row.barcode}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">
                                                                No barcode
                                                            </span>
                                                        )
                                                    ) : row.availableImeis
                                                          .length === 1 ? (
                                                        <div className="space-y-0.5">
                                                            <div className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                                                                <Smartphone
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-blue-500"
                                                                />
                                                                {
                                                                    row
                                                                        .availableImeis[0]
                                                                        .imei1
                                                                }
                                                            </div>
                                                            {row
                                                                .availableImeis[0]
                                                                .imei2 && (
                                                                <div className="text-[10px] font-mono text-slate-400 pl-4">
                                                                    SIM2:{" "}
                                                                    {
                                                                        row
                                                                            .availableImeis[0]
                                                                            .imei2
                                                                    }
                                                                </div>
                                                            )}
                                                            {row.barcode && (
                                                                <div className="text-[10px] font-mono text-slate-400">
                                                                    Bar:{" "}
                                                                    {
                                                                        row.barcode
                                                                    }
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    toggleExpandRow(
                                                                        row.rowKey
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                                                            >
                                                                <Smartphone
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                    className="text-blue-600"
                                                                />
                                                                <span className="font-mono tabular-nums">
                                                                    {
                                                                        selectedCount
                                                                    }{" "}
                                                                    /{" "}
                                                                    {
                                                                        row.availableCount
                                                                    }{" "}
                                                                    IMEIs
                                                                </span>
                                                                {isExpanded ? (
                                                                    <ChevronUp
                                                                        size={
                                                                            13
                                                                        }
                                                                        aria-hidden="true"
                                                                    />
                                                                ) : (
                                                                    <ChevronDown
                                                                        size={
                                                                            13
                                                                        }
                                                                        aria-hidden="true"
                                                                    />
                                                                )}
                                                            </button>
                                                            {row.barcode && (
                                                                <div className="text-[10px] font-mono text-slate-400">
                                                                    Bar:{" "}
                                                                    {
                                                                        row.barcode
                                                                    }
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="py-3 px-3 align-middle text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                                    {formatCurrency(
                                                        row.unitCost
                                                    )}
                                                </td>

                                                <td
                                                    className="py-3 pl-3 pr-5 align-middle text-right whitespace-nowrap"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                >
                                                    {row.hasImei ? (
                                                        <span
                                                            className={`px-2.5 py-1 rounded-lg border font-mono font-semibold tabular-nums ${
                                                                selectedCount >
                                                                0
                                                                    ? "bg-rose-50 border-rose-200 text-rose-700"
                                                                    : "bg-slate-100 border-slate-200 text-slate-700"
                                                            }`}
                                                        >
                                                            {selectedCount} /{" "}
                                                            {row.availableCount}
                                                        </span>
                                                    ) : (
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleQtyChange(
                                                                        row.rowKey,
                                                                        selectedCount -
                                                                            1,
                                                                        row.availableCount
                                                                    )
                                                                }
                                                                disabled={
                                                                    selectedCount <=
                                                                    0
                                                                }
                                                                aria-label={`Decrease quantity for ${row.productName}`}
                                                                className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                            >
                                                                <Minus
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                />
                                                            </button>
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                max={
                                                                    row.availableCount
                                                                }
                                                                value={
                                                                    selectedCount
                                                                }
                                                                onChange={(e) =>
                                                                    handleQtyChange(
                                                                        row.rowKey,
                                                                        e.target
                                                                            .value,
                                                                        row.availableCount
                                                                    )
                                                                }
                                                                aria-label={`Return quantity for ${row.productName} ${row.variantTitle}`}
                                                                className="w-14 h-7 px-1.5 text-center text-xs font-mono font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleQtyChange(
                                                                        row.rowKey,
                                                                        selectedCount +
                                                                            1,
                                                                        row.availableCount
                                                                    )
                                                                }
                                                                disabled={
                                                                    selectedCount >=
                                                                    row.availableCount
                                                                }
                                                                aria-label={`Increase quantity for ${row.productName}`}
                                                                className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                            >
                                                                <Plus
                                                                    size={12}
                                                                    aria-hidden="true"
                                                                />
                                                            </button>
                                                            <span className="text-[11px] text-slate-400 font-mono ml-0.5">
                                                                /{" "}
                                                                {
                                                                    row.availableCount
                                                                }
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>

                                            {/* Expandable IMEI Picker Drawer */}
                                            {isExpanded && (
                                                <tr className="bg-slate-50/90">
                                                    <td
                                                        colSpan={6}
                                                        className="px-5 py-3 border-t border-slate-100"
                                                    >
                                                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                                                            <span className="text-[11px] font-semibold text-slate-600">
                                                                Select IMEIs for{" "}
                                                                <strong className="text-slate-900">
                                                                    {
                                                                        row.productName
                                                                    }
                                                                </strong>{" "}
                                                                (
                                                                {
                                                                    row.variantTitle
                                                                }
                                                                )
                                                                {imeiMatchedBySearch &&
                                                                    ` — filtered by "${searchQuery.trim()}"`}
                                                            </span>
                                                            <div className="flex items-center gap-3 text-[11px] font-semibold">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setSelectedImeisByRow(
                                                                            (
                                                                                prev
                                                                            ) => ({
                                                                                ...prev,
                                                                                [row.rowKey]:
                                                                                    row.availableImeis.map(
                                                                                        (
                                                                                            im
                                                                                        ) =>
                                                                                            im.imei1
                                                                                    ),
                                                                            })
                                                                        )
                                                                    }
                                                                    className="text-blue-600 hover:text-blue-700 cursor-pointer"
                                                                >
                                                                    Select All (
                                                                    {
                                                                        row
                                                                            .availableImeis
                                                                            .length
                                                                    }
                                                                    )
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setSelectedImeisByRow(
                                                                            (
                                                                                prev
                                                                            ) => ({
                                                                                ...prev,
                                                                                [row.rowKey]:
                                                                                    [],
                                                                            })
                                                                        )
                                                                    }
                                                                    className="text-slate-500 hover:text-rose-600 cursor-pointer"
                                                                >
                                                                    Clear
                                                                </button>
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                                            {shownImeis.map(
                                                                (im) => {
                                                                    const isTicked =
                                                                        selectedImeiSet.has(
                                                                            im.imei1
                                                                        );
                                                                    return (
                                                                        <label
                                                                            key={
                                                                                im.imei1
                                                                            }
                                                                            className={`flex items-center gap-2.5 p-2 rounded-xl border transition-colors cursor-pointer ${
                                                                                isTicked
                                                                                    ? "bg-rose-50/70 border-rose-300"
                                                                                    : "bg-white border-slate-200 hover:border-slate-300"
                                                                            }`}
                                                                        >
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={
                                                                                    isTicked
                                                                                }
                                                                                onChange={() =>
                                                                                    toggleSingleImei(
                                                                                        row.rowKey,
                                                                                        im.imei1
                                                                                    )
                                                                                }
                                                                                className="checkbox checkbox-xs checkbox-primary rounded"
                                                                            />
                                                                            <div className="min-w-0">
                                                                                <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                                                                                    {
                                                                                        im.imei1
                                                                                    }
                                                                                </div>
                                                                                {im.imei2 && (
                                                                                    <div className="font-mono text-[10px] text-slate-400 truncate">
                                                                                        SIM2:{" "}
                                                                                        {
                                                                                            im.imei2
                                                                                        }
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        </label>
                                                                    );
                                                                }
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Sticky Footer: Return Mode, Settlement / Dispatch Details & Submit */}
                <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/90 space-y-3 shrink-0">
                
                    {/* Workflow Mode Toggle */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 w-fit shrink-0">
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setReturnMode("warranty_claim")}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    returnMode === "warranty_claim"
                                        ? "bg-indigo-600 text-white shadow-2xs"
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                <Truck size={13} aria-hidden="true" />
                                <span>Warranty Claim (Send &amp; Take Back / Settle)</span>
                            </button>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setReturnMode("immediate")}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    returnMode === "immediate"
                                        ? "bg-rose-600 text-white shadow-2xs"
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                <RotateCcw size={13} aria-hidden="true" />
                                <span>Immediate Refund / Due Clear</span>
                            </button>
                        </div>
                        <p className="text-[11px] text-slate-500">
                            {returnMode === "warranty_claim"
                                ? "Removes defective unit from sellable stock; due/cash stays unchanged until Take Back or Refund/Loss."
                                : "Immediately removes stock and deducts due / records supplier cash refund."}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label
                                htmlFor="return-date-input"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                                {returnMode === "warranty_claim" && dispatchNow
                                    ? "Sent Date"
                                    : "Return Date"}
                            </label>
                            <input
                                id="return-date-input"
                                type="date"
                                value={returnDate}
                                onChange={(e) => setReturnDate(e.target.value)}
                                className="input input-sm w-full h-8 px-3 text-xs bg-white border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500"
                            />
                        </div>

                        {returnMode === "warranty_claim" ? (
                            <div className="flex flex-col justify-end">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-[11px] font-semibold text-slate-500">
                                        Supplier Dispatch Step
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => setDispatchNow(false)}
                                        className={`flex-1 h-8 px-2.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                                            !dispatchNow
                                                ? "bg-amber-50 border-amber-400 text-amber-900"
                                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                                        }`}
                                    >
                                        Pending Send
                                    </button>
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => setDispatchNow(true)}
                                        className={`flex-1 h-8 px-2.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                                            dispatchNow
                                                ? "bg-indigo-50 border-indigo-400 text-indigo-900"
                                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                                        }`}
                                    >
                                        Send Now
                                    </button>
                                </div>
                            </div>
                        ) : (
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
                                    className="select select-sm w-full h-8 bg-white border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                                >
                                    {SETTLEMENT_METHODS.map((m) => (
                                        <option key={m} value={m}>
                                            {m}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {returnMode === "warranty_claim" && dispatchNow ? (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label
                                        htmlFor="return-sending-cost-input"
                                        className="block text-[11px] font-semibold text-slate-500 mb-1"
                                    >
                                        Sending Cost (৳)
                                    </label>
                                    <input
                                        id="return-sending-cost-input"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={totalSendingCost}
                                        onChange={(e) => setTotalSendingCost(e.target.value)}
                                        placeholder="0"
                                        className="input input-sm w-full h-8 px-2.5 text-xs font-mono bg-white border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label
                                        htmlFor="return-reason-input"
                                        className="block text-[11px] font-semibold text-slate-500 mb-1"
                                    >
                                        Reason (Optional)
                                    </label>
                                    <input
                                        id="return-reason-input"
                                        type="text"
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        placeholder="Defective..."
                                        className="input input-sm w-full h-8 px-2.5 text-xs bg-white border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500"
                                    />
                                </div>
                            </div>
                        ) : (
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
                                    className="input input-sm w-full h-8 px-3 text-xs bg-white border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500"
                                />
                            </div>
                        )}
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
                                {returnMode === "warranty_claim" ? "Claim Cost:" : "Total Value:"}{" "}
                                <strong className="text-slate-900">
                                    {formatCurrency(
                                        selectionSummary.totalReturnValue
                                    )}
                                </strong>
                            </span>
                            {returnMode === "immediate" && selectionSummary.totalDueAdjusted > 0 && (
                                <span className="text-amber-700 font-semibold font-mono tabular-nums">
                                    Due Adjusted:{" "}
                                    {formatCurrency(
                                        selectionSummary.totalDueAdjusted
                                    )}
                                </span>
                            )}
                            {returnMode === "immediate" && selectionSummary.totalCashRefunded > 0 && (
                                <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                                    Refund:{" "}
                                    {formatCurrency(
                                        selectionSummary.totalCashRefunded
                                    )}
                                </span>
                            )}
                            {returnMode === "warranty_claim" && (
                                <span className="text-indigo-700 font-semibold">
                                    {dispatchNow ? "Status: Sent to Supplier" : "Status: Pending Send (In Shop)"}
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
                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                    returnMode === "warranty_claim"
                                        ? "bg-indigo-600 hover:bg-indigo-700"
                                        : "bg-rose-600 hover:bg-rose-700"
                                }`}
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
                                        {returnMode === "warranty_claim" && dispatchNow ? (
                                            <Send size={14} aria-hidden="true" />
                                        ) : (
                                            <RotateCcw size={14} aria-hidden="true" />
                                        )}
                                        {returnMode === "warranty_claim"
                                            ? dispatchNow
                                                ? "Send to Supplier"
                                                : "Save Pending Claim"
                                            : "Confirm Return"}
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
