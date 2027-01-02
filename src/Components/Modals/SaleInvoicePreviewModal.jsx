"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import JsBarcode from "jsbarcode";
import Image from "next/image";
import { Download, FileText, Printer, Settings2, X } from "lucide-react";
import { format } from "date-fns";

const STORE_HEADER_STORAGE_KEY = "mrtechworld_ledger_header_v2";
const subscribe = () => () => {};
const DEFAULT_STORE_INFO = {
    name: "MR TECH WORLD",
    address: "GOLANDAMOR RAJBARI, BANGLADESH",
    phone: "01717695920",
    email: "contact@mrtechworld.com",
};

const HALF_A4_PRINTABLE_HEIGHT_MM = 132;
const FULL_A4_MIN_HEIGHT_MM = 272;
const MM_TO_PX = 96 / 25.4;

const loadStoreInfo = () => {
    if (typeof window === "undefined") return DEFAULT_STORE_INFO;
    try {
        const raw = window.localStorage.getItem(STORE_HEADER_STORAGE_KEY);
        if (!raw) return DEFAULT_STORE_INFO;
        const parsed = JSON.parse(raw);
        return {
            ...DEFAULT_STORE_INFO,
            ...parsed,
            name: parsed?.name ?? DEFAULT_STORE_INFO.name,
            address: parsed?.address ?? DEFAULT_STORE_INFO.address,
            phone: parsed?.phone ?? DEFAULT_STORE_INFO.phone,
            email: parsed?.email ?? DEFAULT_STORE_INFO.email,
        };
    } catch {
        return DEFAULT_STORE_INFO;
    }
};

const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

const money = (value) => `৳${(Number(value) || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const getSoldByLabel = (sale) => {
    const raw = sale?.soldBy ?? sale?.createdBy ?? null;
    if (!raw) return "";
    if (typeof raw === "string") return raw.trim();
    if (typeof raw === "object") {
        return String(raw.name || raw.email || "").trim();
    }
    return "";
};

const getPaymentStatusLabel = (sale) => {
    if (String(sale?.orderStatus || "").trim().toLowerCase() === "cancelled") {
        return "Cancelled";
    }
    const due = roundMoney(Math.max(0, Number(sale?.dueAmount) || 0));
    const paid = roundMoney(Math.max(0, Number(sale?.paidAmount) || 0));
    const raw = String(sale?.paymentStatus || "").trim().toLowerCase();
    if (raw === "partial" || (due > 0 && paid > 0)) return "Partial";
    if (raw === "due" || due > 0) return "Due";
    if (raw === "paid" || (due <= 0 && (Boolean(raw) || paid > 0 || Number(sale?.totalPayable) === 0))) {
        return "Paid";
    }
    if (!raw) return "";
    return raw.charAt(0).toUpperCase() + raw.slice(1);
};

const getItemReturnQuantities = (item, itemIndex, saleReturns) => {
    let returnedQty = 0;
    let replacedQty = 0;

    if (Array.isArray(saleReturns) && saleReturns.length > 0) {
        const sProdId = item?.productId ? String(item.productId) : "";
        const sVarId = String(item?.variantId || "").trim();
        const sBarcode = String(item?.barcode || "").trim().toLowerCase();

        for (const sr of saleReturns) {
            if (!sr) continue;
            const isReplace = String(sr.customerAction || "refund").toLowerCase() === "replace";
            for (const li of Array.isArray(sr.items) ? sr.items : []) {
                if (!li) continue;
                const matched = Number.isInteger(li.itemIndex)
                    ? li.itemIndex === itemIndex
                    : Boolean(
                          sProdId &&
                              String(li.productId || "") === sProdId &&
                              ((sVarId && li.variantId && String(li.variantId).trim() === sVarId) ||
                                  (sBarcode && li.barcode && String(li.barcode).trim().toLowerCase() === sBarcode) ||
                                  (!sVarId && !li.variantId))
                      );
                if (!matched) continue;
                const q = Math.max(0, Number(li.quantity) || 0);
                if (isReplace) replacedQty += q;
                else returnedQty += q;
            }
        }
    } else if (item?.replacedQuantity !== undefined && item?.replacedQuantity !== null) {
        replacedQty = Math.max(0, Number(item.replacedQuantity) || 0);
        returnedQty = Math.max(0, Number(item.returnedQuantity) || 0);
    } else if (String(item?.lastCustomerAction || "").toLowerCase() === "replace") {
        replacedQty = Math.max(0, Number(item?.returnedQuantity) || 0);
        returnedQty = 0;
    } else {
        returnedQty = Math.max(0, Number(item?.returnedQuantity) || 0);
    }

    return { returnedQty, replacedQty };
};

const formatImeiEntry = (im) => {
    if (!im) return "";
    if (typeof im === "object") {
        const im1 = String(im.imei1 || im.imei || "").trim();
        const im2 = String(im.imei2 || "").trim();
        if (im1 && im2) return `${im1} / ${im2}`;
        return im1 || im2;
    }
    return String(im).trim();
};

const getItemImeis = (item, itemIndex, saleReturns) => {
    const rawSold =
        Array.isArray(item?.imeis) && item.imeis.length > 0
            ? item.imeis
            : Array.isArray(item?.selectedImeis)
              ? item.selectedImeis
              : [];
    const soldImeis = rawSold.map(formatImeiEntry).filter(Boolean);

    let rawReplacement = Array.isArray(item?.replacementImeis) ? item.replacementImeis : [];
    if (rawReplacement.length === 0 && Array.isArray(saleReturns) && saleReturns.length > 0) {
        const sProdId = item?.productId ? String(item.productId) : "";
        const sVarId = String(item?.variantId || "").trim();
        const collected = [];
        for (const sr of saleReturns) {
            if (!sr || String(sr.customerAction || "").toLowerCase() !== "replace") continue;
            for (const li of Array.isArray(sr.items) ? sr.items : []) {
                if (!li) continue;
                const matched = Number.isInteger(li.itemIndex)
                    ? li.itemIndex === itemIndex
                    : Boolean(
                          sProdId &&
                              String(li.productId || "") === sProdId &&
                              (!sVarId || !li.variantId || String(li.variantId) === sVarId)
                      );
                if (matched && Array.isArray(li.replacementImeis)) {
                    collected.push(...li.replacementImeis);
                }
            }
        }
        rawReplacement = collected;
    }
    const replacementImeis = rawReplacement.map(formatImeiEntry).filter(Boolean);

    return { soldImeis, replacementImeis };
};

const formatWarrantyLabel = (warranty) => {
    const months = Math.max(0, Number(warranty) || 0);
    if (months <= 0) return "";
    return `${months} ${months === 1 ? "Month" : "Months"}`;
};

const buildPrintStyles = (paperSize = "A5") => {
    const isA4 = paperSize === "A4";
    const pageRule = isA4 ? "size: A4 portrait; margin: 10mm;" : "size: A5 landscape; margin: 6mm 8mm;";
    const minHeightMm = isA4 ? FULL_A4_MIN_HEIGHT_MM : HALF_A4_PRINTABLE_HEIGHT_MM;

    return `
/* Keep printable invoice paper crisp light paper on screen even in Dark Theme */
#printable-sale-invoice {
    color-scheme: light;
    background-color: #ffffff !important;
    color: #0f172a !important;
    border-color: #e2e8f0 !important;
}
#printable-sale-invoice .bg-white {
    background-color: #ffffff !important;
}
#printable-sale-invoice .bg-slate-50 {
    background-color: #f8fafc !important;
}
#printable-sale-invoice .text-slate-950 {
    color: #020617 !important;
}
#printable-sale-invoice .text-slate-900 {
    color: #0f172a !important;
}
#printable-sale-invoice .text-slate-800 {
    color: #1e293b !important;
}
#printable-sale-invoice .text-slate-700 {
    color: #334155 !important;
}
#printable-sale-invoice .text-slate-600 {
    color: #475569 !important;
}
#printable-sale-invoice .text-slate-500 {
    color: #64748b !important;
}
#printable-sale-invoice .text-rose-700 {
    color: #be123c !important;
}
#printable-sale-invoice .text-teal-700 {
    color: #0f766e !important;
}
#printable-sale-invoice .border-slate-200 {
    border-color: #e2e8f0 !important;
}
#printable-sale-invoice .border-slate-300 {
    border-color: #cbd5e1 !important;
}
#printable-sale-invoice .border-slate-400 {
    border-color: #94a3b8 !important;
}

@media print {
    @page {
        ${pageRule}
    }
    html, body {
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
    }
    body > *:not(#sale-invoice-print-root) {
        display: none !important;
    }
    #sale-invoice-print-root {
        position: static !important;
        inset: auto !important;
        display: block !important;
        width: 100% !important;
        height: auto !important;
        min-height: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
        overflow: visible !important;
        background: #ffffff !important;
    }
    #sale-invoice-print-root .invoice-modal {
        width: 100% !important;
        max-width: none !important;
        height: auto !important;
        min-height: 0 !important;
        max-height: none !important;
        overflow: visible !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
    }
    #sale-invoice-print-root .invoice-scroll-body {
        height: auto !important;
        min-height: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
        overflow: visible !important;
    }
    #sale-invoice-print-root .invoice-actions,
    #sale-invoice-print-root .invoice-header-editor {
        display: none !important;
    }
    #printable-sale-invoice {
        display: flex !important;
        flex-direction: column !important;
        width: 100% !important;
        max-width: 100% !important;
        min-height: ${minHeightMm}mm !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
        color: #0f172a !important;
    }
    #printable-sale-invoice table {
        width: 100% !important;
        border-collapse: collapse !important;
        page-break-inside: auto !important;
    }
    #printable-sale-invoice thead {
        display: table-header-group !important;
    }
    #printable-sale-invoice tr {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
    }
    #printable-sale-invoice footer {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
    }
}
`;
};

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export default function SaleInvoicePreviewModal({ isOpen, onClose, sale }) {
    const barcodeRef = useRef(null);
    const modalRef = useRef(null);
    const printButtonRef = useRef(null);
    const previousFocusRef = useRef(null);
    const wasOpenRef = useRef(false);
    const innerContentRef = useRef(null);
    const footerInnerRef = useRef(null);
    const a5LimitProbeRef = useRef(null);
    const printStyleRef = useRef(null);

    const [storeInfo, setStoreInfo] = useState(loadStoreInfo);
    const [showHeaderEditor, setShowHeaderEditor] = useState(false);
    const [pageSizeMode, setPageSizeMode] = useState("auto");
    const saleKey = String(sale?._id || sale?.insertedId || sale?.invoiceNo || sale?.saleDate || "");
    const [detectedState, setDetectedState] = useState({ saleKey: "", size: "A5" });

    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const invoiceNo = String(sale?.invoiceNo || sale?._id || sale?.insertedId || "INVOICE");
    const items = Array.isArray(sale?.items) ? sale.items : [];
    const saleReturns =
        Array.isArray(sale?.returnRecords) && sale.returnRecords.length > 0
            ? sale.returnRecords
            : Array.isArray(sale?.returns)
              ? sale.returns
              : [];
    const saleDate = useMemo(() => {
        const value = sale?.saleDate || sale?.createdAt || new Date();
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "" : format(date, "dd MMMM yyyy");
    }, [sale?.saleDate, sale?.createdAt]);

    const detectedPaperSize = detectedState.saleKey === saleKey ? detectedState.size : "A5";
    const activePaperSize = pageSizeMode === "auto" ? detectedPaperSize : pageSizeMode;
    const isA4 = activePaperSize === "A4";

    const updateStoreInfo = (field, value) => {
        setStoreInfo((prev) => {
            const next = { ...prev, [field]: value };
            try {
                window.localStorage.setItem(STORE_HEADER_STORAGE_KEY, JSON.stringify(next));
            } catch {
                // Ignore storage quota or private-mode errors
            }
            return next;
        });
    };

    const measureInvoicePaperSize = useCallback(() => {
        const contentEl = innerContentRef.current;
        if (!contentEl) return "A5";

        const contentHeight = contentEl.getBoundingClientRect().height;
        const footerHeight = footerInnerRef.current
            ? footerInnerRef.current.getBoundingClientRect().height
            : 0;
        const totalMeasuredPx = contentHeight + footerHeight + 16;

        const probeHeight = a5LimitProbeRef.current
            ? a5LimitProbeRef.current.getBoundingClientRect().height
            : 0;
        const maxHalfA4Px =
            probeHeight > 0 ? probeHeight : HALF_A4_PRINTABLE_HEIGHT_MM * MM_TO_PX;

        return totalMeasuredPx > maxHalfA4Px ? "A4" : "A5";
    }, []);

    useEffect(() => {
        if (!isClient || !isOpen || !sale) return undefined;
        let cancelled = false;
        const rafId = window.requestAnimationFrame(() => {
            if (cancelled) return;
            const nextSize = measureInvoicePaperSize();
            setDetectedState({ saleKey, size: nextSize });
        });
        return () => {
            cancelled = true;
            window.cancelAnimationFrame(rafId);
        };
    }, [
        isClient,
        isOpen,
        sale,
        saleKey,
        storeInfo,
        measureInvoicePaperSize,
    ]);

    useEffect(() => {
        if (!isOpen || !sale || !barcodeRef.current) return;
        try {
            JsBarcode(barcodeRef.current, invoiceNo, {
                format: "CODE128",
                displayValue: true,
                fontSize: activePaperSize === "A5" ? 11 : 12,
                height: activePaperSize === "A5" ? 30 : 42,
                margin: 0,
                background: "#ffffff",
                lineColor: "#0f172a",
                text: invoiceNo,
            });
        } catch (error) {
            console.error("Could not generate invoice barcode:", error);
        }
    }, [activePaperSize, invoiceNo, isOpen, sale]);

    useEffect(() => {
        if (!isClient) return undefined;
        const currentlyOpen = Boolean(isOpen && sale);

        if (currentlyOpen && !wasOpenRef.current) {
            wasOpenRef.current = true;
            previousFocusRef.current = document.activeElement;
            const rafId = window.requestAnimationFrame(() => {
                setStoreInfo(loadStoreInfo());
                printButtonRef.current?.focus({ preventScroll: true });
            });
            return () => {
                window.cancelAnimationFrame(rafId);
            };
        }

        if (!currentlyOpen && wasOpenRef.current) {
            wasOpenRef.current = false;
            const prevEl = previousFocusRef.current;
            previousFocusRef.current = null;
            if (
                prevEl &&
                typeof prevEl.focus === "function" &&
                !prevEl.disabled &&
                prevEl !== document.body &&
                document.contains(prevEl)
            ) {
                prevEl.focus({ preventScroll: true });
            }
        }

        return undefined;
    }, [isClient, isOpen, sale]);

    useEffect(() => {
        return () => {
            if (wasOpenRef.current) {
                wasOpenRef.current = false;
                const prevEl = previousFocusRef.current;
                previousFocusRef.current = null;
                if (
                    prevEl &&
                    typeof prevEl.focus === "function" &&
                    !prevEl.disabled &&
                    prevEl !== document.body &&
                    document.contains(prevEl)
                ) {
                    prevEl.focus({ preventScroll: true });
                }
            }
        };
    }, []);

    useEffect(() => {
        if (!isOpen || !sale) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose?.();
                return;
            }
            if (event.key === "Tab" && modalRef.current) {
                const focusables = Array.from(
                    modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
                ).filter((el) => el.offsetParent !== null);

                if (focusables.length === 0) {
                    event.preventDefault();
                    return;
                }

                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const active = document.activeElement;

                if (event.shiftKey) {
                    if (!modalRef.current.contains(active) || active === first) {
                        event.preventDefault();
                        last.focus();
                    }
                } else if (!modalRef.current.contains(active) || active === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, sale, onClose]);

    const printInvoice = () => {
        const targetSize =
            pageSizeMode === "auto" ? measureInvoicePaperSize() : pageSizeMode;

        if (pageSizeMode === "auto") {
            setDetectedState({ saleKey, size: targetSize });
        }
        if (printStyleRef.current) {
            printStyleRef.current.textContent = buildPrintStyles(targetSize);
        }

        const previousTitle = document.title;
        document.title = `Invoice_${invoiceNo.replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
        window.requestAnimationFrame(() => {
            window.print();
            window.setTimeout(() => {
                document.title = previousTitle;
            }, 1500);
        });
    };

    if (!isClient || !isOpen || !sale) return null;

    const displayStoreName = storeInfo.name?.trim() || DEFAULT_STORE_INFO.name;
    const footerParts = [
        storeInfo.address?.trim(),
        storeInfo.phone?.trim() ? `Phone: ${storeInfo.phone.trim()}` : "",
    ].filter(Boolean);

    const soldByLabel = getSoldByLabel(sale);
    const paymentStatusLabel = getPaymentStatusLabel(sale);
    const discountPct =
        String(sale?.discountType || "").toLowerCase() === "percent"
            ? Number(sale?.discountValue) || 0
            : 0;
    const discountLabel = discountPct > 0 ? `Discount (${discountPct}%):` : "Discount:";

    const totalPayable = roundMoney(Number(sale?.totalPayable) || 0);
    const paidAmount = roundMoney(Number(sale?.paidAmount) || 0);
    const dueAmount = roundMoney(Math.max(0, Number(sale?.dueAmount) || 0));
    const refundAmount = roundMoney(Math.max(0, Number(sale?.refundAmount) || 0));
    const rawCashRefunded =
        sale?.effectiveCashRefunded !== undefined && sale?.effectiveCashRefunded !== null
            ? Number(sale.effectiveCashRefunded)
            : sale?.cashRefunded !== undefined && sale?.cashRefunded !== null
              ? Number(sale.cashRefunded)
              : refundAmount;
    const cashRefunded = roundMoney(Math.max(0, rawCashRefunded || 0));
    const netPayableAfterReturn = roundMoney(Math.max(0, totalPayable - refundAmount));

    const isExchange = Boolean(
        sale?.isExchange || sale?.saleType === "exchange" || sale?.exchangeId || sale?.exchangeNo
    );
    const payments = Array.isArray(sale?.payments) ? sale.payments : [];
    const grossCashCollected =
        String(sale?.orderStatus || "").toLowerCase() === "cancelled"
            ? 0
            : sale?.grossCashCollected !== undefined && sale?.grossCashCollected !== null
              ? roundMoney(Number(sale.grossCashCollected) || 0)
              : payments.length > 0
                ? roundMoney(
                      payments.reduce(
                          (sum, p) => sum + (p?.method !== "Exchange" ? Number(p?.amount) || 0 : 0),
                          0
                      )
                  )
                : sale?.paymentMethod !== "Exchange"
                  ? paidAmount
                  : roundMoney(Number(sale?.cashPaid) || 0);
    const derivedExchangeApplied = isExchange
        ? roundMoney(Math.max(0, paidAmount - grossCashCollected))
        : 0;
    const exchangeApplied =
        isExchange && derivedExchangeApplied <= 0
            ? roundMoney(
                  Math.min(
                      totalPayable,
                      Math.max(0, Number(sale?.exchangeCredit ?? sale?.exchangeDevice?.exchangeValue) || 0)
                  )
              )
            : derivedExchangeApplied;

    return createPortal(
        <div
            id="sale-invoice-print-root"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose?.();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto print:static print:block print:p-0 print:bg-white print:overflow-visible"
        >
            <style ref={printStyleRef}>{buildPrintStyles(activePaperSize)}</style>
            <div
                ref={a5LimitProbeRef}
                aria-hidden="true"
                className="fixed -left-[9999px] top-0 w-0 h-[132mm] pointer-events-none opacity-0 print:hidden"
            />
            <section
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-label={`Invoice preview ${invoiceNo}`}
                onClick={(event) => event.stopPropagation()}
                className="invoice-modal bg-slate-100 rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[95vh] flex flex-col overflow-hidden print:static print:border-none print:shadow-none print:max-w-none print:max-h-none print:w-full print:h-auto print:rounded-none print:overflow-visible print:bg-white"
            >
                <div className="invoice-actions flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-white shrink-0 print:hidden">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                        <FileText size={17} className="text-blue-600" /> Invoice Preview — {invoiceNo}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="select select-sm w-auto rounded-xl bg-white border-slate-300 text-xs font-bold text-slate-800 cursor-pointer focus-within:outline-none focus-within:border-blue-500">
                            <span className="label text-[11px] font-semibold text-slate-500">Paper:</span>
                            <select
                                aria-label="Invoice print paper size"
                                value={pageSizeMode}
                                onChange={(event) => setPageSizeMode(event.target.value)}
                                className="cursor-pointer"
                            >
                                <option value="auto" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                                    Auto ({detectedPaperSize === "A4" ? "Full A4" : "Half A4 / A5"})
                                </option>
                                <option value="A5" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                                    Half A4 (A5)
                                </option>
                                <option value="A4" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                                    Full A4
                                </option>
                            </select>
                        </label>
                        <button
                            type="button"
                            onClick={() => setShowHeaderEditor((prev) => !prev)}
                            aria-label="Invoice store header settings"
                            aria-expanded={showHeaderEditor}
                            title="Settings"
                            className={`btn btn-sm btn-square border rounded-xl cursor-pointer ${
                                showHeaderEditor
                                    ? "bg-blue-50 text-blue-700 border-blue-300"
                                    : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                            }`}
                        >
                            <Settings2 size={15} />
                        </button>
                        <button
                            ref={printButtonRef}
                            type="button"
                            onClick={printInvoice}
                            className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none rounded-xl gap-1.5 font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <Printer size={14} /> Print
                        </button>
                        <button
                            type="button"
                            onClick={printInvoice}
                            title="Save as PDF"
                            className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl gap-1.5 font-bold cursor-pointer"
                        >
                            <Download size={14} /> Save as PDF
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close invoice preview"
                            className="btn btn-sm btn-ghost btn-circle text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {showHeaderEditor && (
                    <div className="invoice-header-editor px-4 sm:px-5 py-3 bg-blue-50/70 dark:bg-slate-800/80 border-b border-blue-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs print:hidden">
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Shop / Company Name
                            </label>
                            <input
                                type="text"
                                value={storeInfo.name}
                                onChange={(event) => updateStoreInfo("name", event.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Address
                            </label>
                            <input
                                type="text"
                                value={storeInfo.address}
                                onChange={(event) => updateStoreInfo("address", event.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Mobile / Phone
                            </label>
                            <input
                                type="text"
                                value={storeInfo.phone}
                                onChange={(event) => updateStoreInfo("phone", event.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Email
                            </label>
                            <input
                                type="email"
                                value={storeInfo.email}
                                onChange={(event) => updateStoreInfo("email", event.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                    </div>
                )}

                <div className="invoice-scroll-body overflow-y-auto p-3 sm:p-6 print:overflow-visible print:p-0">
                    <article
                        id="printable-sale-invoice"
                        className={`invoice-paper mx-auto w-full max-w-[210mm] bg-white text-slate-900 shadow-sm border border-slate-200 flex flex-col print:max-w-none print:p-0 print:border-0 print:shadow-none ${
                            isA4 ? "min-h-[272mm] p-7 sm:p-10" : "min-h-[132mm] p-5 sm:p-6"
                        }`}
                    >
                        <div ref={innerContentRef}>
                            <header className={`flex justify-between items-start gap-4 border-b-[5px] border-blue-600 ${isA4 ? "pb-4" : "pb-3"}`}>
                                <div className="flex gap-3.5 items-center min-w-0">
                                    <Image
                                        src="/logo.jpeg"
                                        width={110}
                                        height={78}
                                        unoptimized
                                        alt="Mr Tech World logo"
                                        className={isA4 ? "object-contain w-24 h-20 shrink-0" : "object-contain w-16 h-12 shrink-0"}
                                    />
                                    <div className="min-w-0">
                                        <h1 className={`${isA4 ? "text-xl" : "text-lg"} font-extrabold text-slate-900 leading-tight`}>
                                            {displayStoreName}
                                        </h1>
                                        {storeInfo.address?.trim() && (
                                            <p className={isA4 ? "text-sm text-slate-700" : "text-xs text-slate-700"}>
                                                {storeInfo.address}
                                            </p>
                                        )}
                                        {(storeInfo.phone?.trim() || storeInfo.email?.trim()) && (
                                            <p className={isA4 ? "text-sm text-slate-700" : "text-xs text-slate-700"}>
                                                {storeInfo.phone?.trim() ? `Phone: ${storeInfo.phone.trim()}` : ""}
                                                {storeInfo.phone?.trim() && storeInfo.email?.trim() ? " | " : ""}
                                                {storeInfo.email?.trim() ? `Email: ${storeInfo.email.trim()}` : ""}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="pt-1 text-center shrink-0">
                                    <svg ref={barcodeRef} aria-label={`Barcode for invoice ${invoiceNo}`} />
                                </div>
                            </header>

                            <section className={`flex justify-between gap-6 ${isA4 ? "py-5 text-sm" : "py-2.5 text-xs"}`}>
                                <div>
                                    <h2 className="font-bold text-slate-900">Bill To:</h2>
                                    <p className="text-slate-800">{sale.customer?.name || "Walk-In Customer"}</p>
                                    {sale.customer?.phone && <p className="text-slate-700">Phone: {sale.customer.phone}</p>}
                                    {isExchange && sale.exchangeDevice?.productName && (
                                        <p className="text-slate-700">
                                            Trade-In: {sale.exchangeDevice.productName}
                                            {sale.exchangeDevice.variantTitle ? ` (${sale.exchangeDevice.variantTitle})` : ""}
                                        </p>
                                    )}
                                </div>
                                <div className="text-right text-slate-800">
                                    <p><strong>Invoice #:</strong> {invoiceNo}</p>
                                    {isExchange && sale.exchangeNo && (
                                        <p><strong>Exchange #:</strong> {sale.exchangeNo}</p>
                                    )}
                                    <p><strong>Date:</strong> {saleDate}</p>
                                    {paymentStatusLabel && <p><strong>Status:</strong> {paymentStatusLabel}</p>}
                                    {soldByLabel && <p><strong>Sold By:</strong> {soldByLabel}</p>}
                                </div>
                            </section>

                            <table className={`w-full border-collapse ${isA4 ? "text-sm" : "text-xs"}`}>
                                <thead>
                                    <tr className="bg-sky-900 text-white">
                                        <th className={`border border-slate-400 text-left ${isA4 ? "px-2.5 py-2" : "px-2 py-1.5"}`}>Item #</th>
                                        <th className={`border border-slate-400 text-left ${isA4 ? "px-2.5 py-2" : "px-2 py-1.5"}`}>Description</th>
                                        <th className={`border border-slate-400 text-right ${isA4 ? "px-2.5 py-2" : "px-2 py-1.5"}`}>Qty</th>
                                        <th className={`border border-slate-400 text-right ${isA4 ? "px-2.5 py-2" : "px-2 py-1.5"}`}>Unit Price</th>
                                        <th className={`border border-slate-400 text-right ${isA4 ? "px-2.5 py-2" : "px-2 py-1.5"}`}>Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((item, index) => {
                                        const { soldImeis, replacementImeis } = getItemImeis(item, index, saleReturns);
                                        const { returnedQty, replacedQty } = getItemReturnQuantities(item, index, saleReturns);
                                        const warrantyLabel = formatWarrantyLabel(item?.warranty);
                                        const cellPad = isA4 ? "px-2.5 py-2" : "px-2 py-1.5";

                                        return (
                                            <tr key={item._id || `${item.productId || item.name}-${index}`}>
                                                <td className={`border border-slate-300 ${cellPad} text-center align-top`}>{index + 1}</td>
                                                <td className={`border border-slate-300 ${cellPad} align-top`}>
                                                    <div className="font-medium text-slate-900">
                                                        {item.name || "Product"}
                                                        {item.variantTitle ? ` (${item.variantTitle})` : ""}
                                                    </div>
                                                    {soldImeis.length > 0 && (
                                                        <div className="mt-0.5 text-[11px] leading-snug text-slate-700">
                                                            <span className="font-semibold text-slate-800">
                                                                {soldImeis.length > 1 ? "IMEIs:" : "IMEI:"}
                                                            </span>{" "}
                                                            {soldImeis.map((imStr, imIdx) => (
                                                                <span key={`${imStr}-${imIdx}`} className="inline-block font-mono">
                                                                    {imStr}
                                                                    {imIdx < soldImeis.length - 1 ? ",\u00A0" : ""}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {replacementImeis.length > 0 && (
                                                        <div className="mt-0.5 text-[11px] leading-snug text-slate-700">
                                                            <span className="font-semibold text-slate-800">
                                                                {replacementImeis.length > 1 ? "Replacement IMEIs:" : "Replacement IMEI:"}
                                                            </span>{" "}
                                                            {replacementImeis.map((imStr, imIdx) => (
                                                                <span key={`${imStr}-${imIdx}`} className="inline-block font-mono">
                                                                    {imStr}
                                                                    {imIdx < replacementImeis.length - 1 ? ",\u00A0" : ""}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {warrantyLabel && (
                                                        <div className="mt-0.5 text-[11px] leading-snug text-slate-700">
                                                            <span className="font-semibold text-slate-800">Warranty:</span> {warrantyLabel}
                                                        </div>
                                                    )}
                                                    {(returnedQty > 0 || replacedQty > 0) && (
                                                        <div className="mt-0.5 text-[11px] leading-snug text-rose-700 font-medium">
                                                            {returnedQty > 0 ? `Returned: ${returnedQty}` : ""}
                                                            {returnedQty > 0 && replacedQty > 0 ? " • " : ""}
                                                            {replacedQty > 0 ? `Replaced (Warranty): ${replacedQty}` : ""}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className={`border border-slate-300 ${cellPad} text-right align-top tabular-nums`}>
                                                    <div>{Number(item.quantity) || 0}</div>
                                                    {returnedQty > 0 && (
                                                        <div className="text-[10px] font-semibold text-rose-700">-{returnedQty} Ret</div>
                                                    )}
                                                </td>
                                                <td className={`border border-slate-300 ${cellPad} text-right align-top tabular-nums`}>{money(item.unitPrice)}</td>
                                                <td className={`border border-slate-300 ${cellPad} text-right align-top tabular-nums`}>{money(item.total ?? (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0))}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>

                            <div className={isA4 ? "mt-3 ml-auto w-full max-w-sm text-sm" : "mt-2 ml-auto w-full max-w-xs text-xs"}>
                                <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Subtotal:</strong><span>{money(sale.subtotal)}</span></div>
                                {Number(sale.discountAmount) > 0 && <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>{discountLabel}</strong><span>-{money(sale.discountAmount)}</span></div>}
                                {Number(sale.deliveryFee) > 0 && <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Delivery:</strong><span>{money(sale.deliveryFee)}</span></div>}
                                <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Total:</strong><strong>{money(totalPayable)}</strong></div>
                                {refundAmount > 0 && (
                                    <>
                                        <div className={`flex justify-between border-b border-slate-300 text-rose-700 ${isA4 ? "py-2" : "py-1"}`}><strong>Return / Refund:</strong><span>-{money(refundAmount)}</span></div>
                                        <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Net Total:</strong><strong>{money(netPayableAfterReturn)}</strong></div>
                                    </>
                                )}
                                {isExchange && exchangeApplied > 0 ? (
                                    <>
                                        <div className={`flex justify-between border-b border-slate-300 text-teal-700 ${isA4 ? "py-2" : "py-1"}`}><strong>Exchange Trade-In:</strong><span>-{money(exchangeApplied)}</span></div>
                                        <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Cash Paid:</strong><span>{money(grossCashCollected)}</span></div>
                                    </>
                                ) : (
                                    <div className={`flex justify-between border-b border-slate-300 ${isA4 ? "py-2" : "py-1"}`}><strong>Paid:</strong><span>{money(paidAmount)}</span></div>
                                )}
                                {cashRefunded > 0 && (
                                    <div className={`flex justify-between border-b border-slate-300 text-rose-700 ${isA4 ? "py-2" : "py-1"}`}><strong>Cash Refunded:</strong><span>-{money(cashRefunded)}</span></div>
                                )}
                                <div className={`flex justify-between ${isA4 ? "py-2" : "py-1"}`}><strong>Total Due:</strong><strong>{money(dueAmount)}</strong></div>
                            </div>
                        </div>

                        <footer className={isA4 ? "mt-auto pt-8 text-center text-xs text-slate-700" : "mt-auto pt-3 text-center text-[11px] text-slate-700"}>
                            <div ref={footerInnerRef}>
                                <div className="border-t border-slate-400 pt-2.5">
                                    Thank you for shopping with {displayStoreName}. Original invoice is required for warranty claims.
                                </div>
                                <div className="mt-1.5 font-bold text-slate-900">
                                    {displayStoreName}
                                    {footerParts.length > 0 && (
                                        <span className="font-normal text-slate-700"> • {footerParts.join(" • ")}</span>
                                    )}
                                </div>
                            </div>
                        </footer>
                    </article>
                </div>
            </section>
        </div>,
        document.body
    );
}
