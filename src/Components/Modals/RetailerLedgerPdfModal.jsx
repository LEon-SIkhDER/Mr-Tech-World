"use client";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { format } from "date-fns";
import { Download, FileText, Printer, Settings2, X } from "lucide-react";

const subscribe = () => () => {};

const STORE_HEADER_STORAGE_KEY = "mrtechworld_ledger_header_v2";

const DEFAULT_STORE_INFO = {
    name: "MR TECH WORLD",
    address: "GOLANDAMOR RAJBARI",
    phone: "01717695920",
};

const loadStoreInfo = () => {
    if (typeof window === "undefined") return DEFAULT_STORE_INFO;
    try {
        const raw = window.localStorage.getItem(STORE_HEADER_STORAGE_KEY);
        if (!raw) return DEFAULT_STORE_INFO;
        const parsed = JSON.parse(raw);
        return {
            name: parsed?.name || DEFAULT_STORE_INFO.name,
            address: parsed?.address ?? DEFAULT_STORE_INFO.address,
            phone: parsed?.phone ?? DEFAULT_STORE_INFO.phone,
        };
    } catch {
        return DEFAULT_STORE_INFO;
    }
};

const fmtNum = (val, decimals = 2) => {
    const num = Number(val) || 0;
    return num.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    });
};

const formatLedgerDate = (d) => {
    if (!d) return "—";
    try {
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return format(dt, "dd MMM yyyy");
    } catch {
        return String(d);
    }
};

const formatPrintTimestamp = (d) => {
    try {
        return format(d, "dd/MM/yyyy h:mm:ss a");
    } catch {
        return "";
    }
};

const printStyles = `
@media print {
    @page {
        size: A5 landscape;
        margin: 5mm 6mm 6mm 6mm;
    }
    html, body {
        height: auto !important;
        overflow: visible !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
    }
    body > *:not(#retailer-ledger-print-root) {
        display: none !important;
    }
    #retailer-ledger-print-root {
        position: static !important;
        inset: auto !important;
        display: block !important;
        width: 100% !important;
        height: auto !important;
        padding: 0 !important;
        margin: 0 !important;
        background: #ffffff !important;
        overflow: visible !important;
    }
    #printable-retailer-ledger {
        display: flex !important;
        flex-direction: column !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        min-height: 135mm !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        box-shadow: none !important;
        background: #ffffff !important;
        color: #0f172a !important;
    }
    #printable-retailer-ledger table {
        width: 100% !important;
        border-collapse: collapse !important;
        page-break-inside: auto !important;
    }
    #printable-retailer-ledger thead {
        display: table-header-group !important;
    }
    #printable-retailer-ledger tr {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
    }
    #printable-retailer-ledger tfoot {
        display: table-row-group !important;
    }
}
`;

export default function RetailerLedgerPdfModal({
    isOpen,
    onClose,
    retailer,
    ledger = [],
    sales = [],
    startDate = "",
    endDate = "",
    printedBy = "Admin",
}) {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const [storeInfo, setStoreInfo] = useState(() => loadStoreInfo());
    const [showHeaderEditor, setShowHeaderEditor] = useState(false);
    const [printColorLogo, setPrintColorLogo] = useState(false);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, onClose]);

    const updateStoreInfo = (field, value) => {
        setStoreInfo((prev) => {
            const next = { ...prev, [field]: value };
            try {
                window.localStorage.setItem(STORE_HEADER_STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
        });
    };

    // Always render chronologically (oldest -> newest) in the Ledger Account PDF
    const chronologicalLedger = useMemo(() => {
        const list = Array.isArray(ledger) ? [...ledger] : [];
        list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        return list;
    }, [ledger]);

    // Map saleId -> full sale document so Particulars can list every item line cleanly
    const saleById = useMemo(() => {
        const map = new Map();
        (Array.isArray(sales) ? sales : []).forEach((s) => {
            if (s?._id) map.set(String(s._id), s);
        });
        return map;
    }, [sales]);

    // Compute opening balance prior to the first visible entry when date-filtered
    const openingBalance = useMemo(() => {
        if (chronologicalLedger.length === 0) return 0;
        const first = chronologicalLedger[0];
        const delta = Number(first.netDelta) || 0;
        const after = Number(first.runningDue) || 0;
        const prior = Math.round((after - delta) * 100) / 100;
        return prior > 0 ? prior : 0;
    }, [chronologicalLedger]);

    const showOpeningRow = Boolean(startDate) || openingBalance > 0;

    // Build table rows matching the reference Ledger Account columns
    const ledgerTableRows = useMemo(() => {
        return chronologicalLedger.map((entry) => {
            const matchedSale = entry.saleId ? saleById.get(String(entry.saleId)) : null;

            let vchType = "Transaction";
            let itemLines = [];
            let enteredBy = "";
            let remarks = "";
            let debitSales = 0;
            let debitAdj = 0;
            let creditCash = 0;
            let creditReturn = 0;
            let creditAdj = 0;
            let creditCcReturn = 0;

            if (entry.entryType === "sale") {
                vchType = "Sales";
                const saleItems = Array.isArray(matchedSale?.items) ? matchedSale.items : [];
                if (saleItems.length > 0) {
                    itemLines = saleItems.map((it) => {
                        const qty = Number(it.quantity) || 1;
                        const unitPrice = Number(it.unitPrice) || 0;
                        const lineTotal = Number(it.total) || qty * unitPrice;
                        const variant = it.variantTitle ? ` (${it.variantTitle})` : "";
                        return `${it.name || "Product"}${variant} — ${fmtNum(qty)} Pcs × ${fmtNum(unitPrice)} = ${fmtNum(lineTotal)}`;
                    });
                } else if (entry.description) {
                    itemLines = [entry.description];
                }
                if (Number(matchedSale?.discountAmount) > 0) {
                    itemLines.push(`Discount: ${fmtNum(matchedSale.discountAmount)}`);
                }
                enteredBy = matchedSale?.soldBy?.name || matchedSale?.createdBy?.name || "";
                remarks = matchedSale?.note || "";
                debitSales = Number(entry.debit) || 0;
                creditCash = Number(entry.paidOnSale) || 0;
            } else if (entry.entryType === "due_collection") {
                vchType =
                    entry.method && entry.method !== "Cash"
                        ? `${entry.method} Collection`
                        : "Cash Collection";
                itemLines = [entry.description || `Due collected via ${entry.method || "Cash"}`];
                remarks = entry.note || "";
                creditCash = Number(entry.credit) || 0;
            } else if (entry.entryType === "return") {
                vchType = entry.customerAction === "replace" ? "Replacement" : "Sales Return";
                const returnsArr = Array.isArray(matchedSale?.returns) ? matchedSale.returns : [];
                const matchedRet = returnsArr.find(
                    (r) =>
                        Boolean(entry.reference) &&
                        (r.returnNo === entry.reference || r.returnId === entry.reference)
                );
                const retItems = Array.isArray(matchedRet?.items) ? matchedRet.items : [];
                if (retItems.length > 0) {
                    itemLines = retItems.map((it) => {
                        const qty = Number(it.quantity) || 1;
                        const unitPrice = Number(it.unitPrice ?? it.refundUnitPrice) || 0;
                        const lineTotal = Number(it.total ?? it.refundAmount) || qty * unitPrice;
                        return `${it.name || "Item"} — ${qty} Pcs × ${fmtNum(unitPrice)} = ${fmtNum(lineTotal)}`;
                    });
                } else if (entry.description) {
                    itemLines = [entry.description];
                }
                remarks = entry.reason || "";
                creditReturn = Number(entry.dueAdjusted ?? entry.credit) || 0;
                creditCcReturn = Number(entry.cashRefunded) || 0;
            }

            return {
                id: entry.id,
                date: formatLedgerDate(entry.date),
                vchType,
                itemLines,
                enteredBy,
                remarks,
                invNo: entry.invoiceNo || entry.reference || "",
                debitSales,
                debitAdj,
                creditCash,
                creditReturn,
                creditAdj,
                creditCcReturn,
                balance: Number(entry.runningDue) || 0,
            };
        });
    }, [chronologicalLedger, saleById]);

    const totals = useMemo(() => {
        return ledgerTableRows.reduce(
            (acc, row) => ({
                debitSales: acc.debitSales + row.debitSales,
                debitAdj: acc.debitAdj + row.debitAdj,
                creditCash: acc.creditCash + row.creditCash,
                creditReturn: acc.creditReturn + row.creditReturn,
                creditAdj: acc.creditAdj + row.creditAdj,
                creditCcReturn: acc.creditCcReturn + row.creditCcReturn,
            }),
            {
                debitSales: 0,
                debitAdj: 0,
                creditCash: 0,
                creditReturn: 0,
                creditAdj: 0,
                creditCcReturn: 0,
            }
        );
    }, [ledgerTableRows]);

    const closingBalance = useMemo(() => {
        if (ledgerTableRows.length > 0) {
            return ledgerTableRows[ledgerTableRows.length - 1].balance;
        }
        return openingBalance;
    }, [ledgerTableRows, openingBalance]);

    const periodText = useMemo(() => {
        if (startDate && endDate) {
            return `${formatLedgerDate(`${startDate}T00:00:00`)} to ${formatLedgerDate(`${endDate}T00:00:00`)}`;
        }
        if (startDate) {
            return `From ${formatLedgerDate(`${startDate}T00:00:00`)}`;
        }
        if (endDate) {
            return `Up to ${formatLedgerDate(`${endDate}T00:00:00`)}`;
        }
        if (chronologicalLedger.length > 0) {
            const first = formatLedgerDate(chronologicalLedger[0].date);
            const last = formatLedgerDate(chronologicalLedger[chronologicalLedger.length - 1].date);
            return first === last ? first : `${first} to ${last}`;
        }
        return "All Time";
    }, [startDate, endDate, chronologicalLedger]);

    const triggerPrint = () => {
        const prevTitle = document.title;
        const safeName = String(retailer?.name || "Retailer").replace(/[^a-zA-Z0-9_-]+/g, "_");
        const codeTag = retailer?.retailerCode ? `_${retailer.retailerCode}` : "";
        const stamp = format(new Date(), "yyyy-MM-dd");
        document.title = `Ledger_Account_${safeName}${codeTag}_${stamp}`;
        window.print();
        setTimeout(() => {
            document.title = prevTitle;
        }, 1500);
    };

    if (!isClient || !isOpen || !retailer) return null;

    const printedAt = formatPrintTimestamp(new Date());
    const retailerDisplayTitle = retailer.retailerCode
        ? `${retailer.name} (${retailer.retailerCode})`
        : retailer.name;

    return createPortal(
        <div
            id="retailer-ledger-print-root"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto print:static print:p-0 print:m-0 print:bg-white print:overflow-visible print:block print:w-full print:h-auto"
        >
            <style>{printStyles}</style>

            {/* Modal Container */}
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-slate-100 rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[95vh] flex flex-col overflow-hidden print:static print:border-none print:shadow-none print:max-w-none print:max-h-none print:w-full print:h-auto print:rounded-none print:overflow-visible print:bg-white"
            >
                {/* Modal Action Bar (Hidden in Print) */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-white shrink-0 print:hidden">
                    <div className="flex items-center gap-2">
                        <FileText size={17} className="text-blue-600" />
                        <span className="font-bold text-slate-800 text-sm">
                            Ledger Account — {retailerDisplayTitle}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowHeaderEditor((v) => !v)}
                            aria-label="Ledger settings"
                            aria-expanded={showHeaderEditor}
                            className={`btn btn-sm btn-square border rounded-xl cursor-pointer ${
                                showHeaderEditor
                                    ? "bg-blue-50 text-blue-700 border-blue-300"
                                    : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                            }`}
                            title="Settings"
                        >
                            <Settings2 size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={triggerPrint}
                            className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none rounded-xl gap-1.5 font-bold cursor-pointer"
                        >
                            <Printer size={14} /> Print
                        </button>
                        <button
                            type="button"
                            onClick={triggerPrint}
                            className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl gap-1.5 font-bold cursor-pointer"
                            title="Save as PDF"
                        >
                            <Download size={14} /> Save as PDF
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close ledger preview"
                            className="btn btn-sm btn-ghost btn-circle text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Optional Store Header Editor (Hidden in Print) */}
                {showHeaderEditor && (
                    <div className="px-4 sm:px-5 py-3 bg-blue-50/80 border-b border-blue-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs print:hidden">
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Shop / Company Name
                            </label>
                            <input
                                type="text"
                                value={storeInfo.name}
                                onChange={(e) => updateStoreInfo("name", e.target.value)}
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
                                onChange={(e) => updateStoreInfo("address", e.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                                Mobile Number
                            </label>
                            <input
                                type="text"
                                value={storeInfo.phone}
                                onChange={(e) => updateStoreInfo("phone", e.target.value)}
                                className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-slate-800"
                            />
                        </div>
                        <div className="sm:col-span-3 pt-1.5 flex items-center border-t border-blue-100">
                            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={printColorLogo}
                                    onChange={(e) => setPrintColorLogo(e.target.checked)}
                                    className="checkbox checkbox-xs checkbox-primary rounded-xs border-slate-400"
                                />
                                <span>Print logo in color</span>
                                <span className="text-[11px] font-normal text-slate-500">
                                    (Unchecked prints black &amp; white)
                                </span>
                            </label>
                        </div>
                    </div>
                )}

                {/* Printable A5 Landscape Sheet Preview (210mm x 148mm aspect ratio) */}
                <div className="p-3 sm:p-5 overflow-auto flex-1 print:p-0 print:overflow-visible text-slate-900 font-sans">
                    <div
                        id="printable-retailer-ledger"
                        className="w-[794px] min-w-[794px] min-h-[559px] mx-auto bg-white text-slate-900 px-6 py-5 rounded-lg border border-slate-200 shadow-sm flex flex-col print:p-0 print:w-full print:min-w-0 print:min-h-[135mm] print:border-none print:rounded-none print:shadow-none"
                    >
                        <div className="flex-1">
                        {/* Top Header */}
                        <div className="flex items-start justify-between pb-1.5 border-b-[1.5px] border-slate-900">
                            <div className="w-24 shrink-0 flex items-center justify-start pt-0.5">
                                <Image
                                    src="/logo.jpeg"
                                    alt={storeInfo.name || "MR TECH WORLD"}
                                    width={96}
                                    height={40}
                                    unoptimized
                                    className={`h-9 w-auto object-contain rounded-xs transition-all ${
                                        printColorLogo ? "" : "grayscale"
                                    }`}
                                    onError={(e) => {
                                        e.currentTarget.style.display = "none";
                                    }}
                                />
                            </div>

                            <div className="flex-1 text-center leading-tight">
                                <h1 className="text-[14px] font-extrabold tracking-wide text-slate-950 uppercase">
                                    {storeInfo.name || "MR TECH WORLD"}
                                </h1>
                                {storeInfo.address && (
                                    <p className="text-[10px] font-semibold text-slate-800 mt-0.5 uppercase tracking-wide">
                                        {storeInfo.address}
                                    </p>
                                )}
                                {storeInfo.phone && (
                                    <p className="text-[10px] font-semibold text-slate-800 mt-0.5">
                                        Mobile Number: {storeInfo.phone}
                                    </p>
                                )}
                            </div>

                            <div className="w-36 shrink-0 text-right text-[8.5px] text-slate-600 pt-0.5 leading-snug">
                                <div className="font-semibold text-slate-800">Printed On</div>
                                <div className="tabular-nums">{printedAt}</div>
                            </div>
                        </div>

                        {/* Account & Period Subheader */}
                        <div className="grid grid-cols-12 items-end pt-1.5 pb-2 text-[9.5px] leading-snug gap-2">
                            <div className="col-span-5 space-y-0.5 text-slate-900">
                                <div className="font-extrabold uppercase tracking-tight text-[10.5px] text-slate-950">
                                    {retailerDisplayTitle}
                                </div>
                                {retailer.phone && (
                                    <div className="font-semibold text-slate-700">
                                        Contact: <span className="tabular-nums">{retailer.phone}</span>
                                    </div>
                                )}
                                {retailer.address && (
                                    <div className="font-semibold uppercase text-slate-700">
                                        {retailer.address}
                                    </div>
                                )}
                            </div>

                            <div className="col-span-4 text-center space-y-0.5">
                                <div className="inline-block text-[11px] font-extrabold text-slate-950 tracking-wide border-b border-slate-800 px-2 pb-0.5">
                                    Ledger Account
                                </div>
                                <div className="text-[9.5px] font-bold text-slate-700">
                                    {periodText}
                                </div>
                            </div>

                            <div className="col-span-3 flex justify-end">
                                <div className="border border-slate-400 rounded-sm px-2 py-1 bg-slate-50 text-right min-w-[115px]">
                                    <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
                                        Closing Balance
                                    </div>
                                    <div className="text-[10.5px] font-extrabold tabular-nums text-slate-950">
                                        {fmtNum(closingBalance)}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Polished A5 Ledger Table */}
                        <table className="w-full border-collapse border border-slate-800 text-[8.5px] leading-[1.28] text-slate-900">
                            <thead>
                                <tr
                                    className="bg-[#e2e8f0] font-bold text-center text-slate-950"
                                    style={{ backgroundColor: "#e2e8f0" }}
                                >
                                    <th rowSpan={2} className="border border-slate-800 px-1 py-1 w-[58px]">
                                        Date
                                    </th>
                                    <th rowSpan={2} className="border border-slate-800 px-1 py-1 w-[62px]">
                                        Vch. Type
                                    </th>
                                    <th rowSpan={2} className="border border-slate-800 px-1.5 py-1">
                                        Particulars
                                    </th>
                                    <th rowSpan={2} className="border border-slate-800 px-1 py-1 w-[52px]">
                                        Remarks
                                    </th>
                                    <th rowSpan={2} className="border border-slate-800 px-1 py-1 w-[52px]">
                                        Inv No
                                    </th>
                                    <th colSpan={2} className="border border-slate-800 px-1 py-0.5">
                                        Debit
                                    </th>
                                    <th colSpan={4} className="border border-slate-800 px-1 py-0.5">
                                        Credit
                                    </th>
                                    <th rowSpan={2} className="border border-slate-800 px-1 py-1 w-[58px]">
                                        Balance
                                    </th>
                                </tr>
                                <tr
                                    className="bg-[#e2e8f0] font-bold text-center text-slate-950"
                                    style={{ backgroundColor: "#e2e8f0" }}
                                >
                                    <th className="border border-slate-800 px-1 py-0.5 w-[54px]">Sales</th>
                                    <th className="border border-slate-800 px-1 py-0.5 w-[44px]">Adj/Dis</th>
                                    <th className="border border-slate-800 px-1 py-0.5 w-[54px]">Cash/Bank</th>
                                    <th className="border border-slate-800 px-1 py-0.5 w-[50px]">Return</th>
                                    <th className="border border-slate-800 px-1 py-0.5 w-[44px]">Adj/Dis</th>
                                    <th className="border border-slate-800 px-1 py-0.5 w-[46px]">CC Return</th>
                                </tr>
                            </thead>

                            <tbody>
                                {showOpeningRow && (
                                    <tr className="align-top bg-slate-50/70">
                                        <td className="border border-slate-700 px-1 py-1 whitespace-nowrap">
                                            {startDate
                                                ? formatLedgerDate(`${startDate}T00:00:00`)
                                                : chronologicalLedger[0]
                                                ? formatLedgerDate(chronologicalLedger[0].date)
                                                : "—"}
                                        </td>
                                        <td className="border border-slate-700 px-1 py-1" />
                                        <td className="border border-slate-700 px-1.5 py-1 font-semibold">
                                            Opening Balance
                                        </td>
                                        <td className="border border-slate-700 px-1 py-1" />
                                        <td className="border border-slate-700 px-1 py-1" />
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0.00</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0.00</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0.00</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0.00</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0.00</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right tabular-nums">0</td>
                                        <td className="border border-slate-700 px-1 py-1 text-right font-bold tabular-nums">
                                            {fmtNum(openingBalance)}
                                        </td>
                                    </tr>
                                )}

                                {ledgerTableRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={12}
                                            className="border border-slate-700 px-3 py-5 text-center text-slate-500"
                                        >
                                            No ledger entries found for this period.
                                        </td>
                                    </tr>
                                ) : (
                                    ledgerTableRows.map((row, idx) => (
                                        <tr
                                            key={row.id}
                                            className={`align-top ${idx % 2 === 1 ? "bg-slate-50/50" : "bg-white"}`}
                                        >
                                            <td className="border border-slate-700 px-1 py-1 whitespace-nowrap">
                                                {row.date}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 whitespace-nowrap font-semibold">
                                                {row.vchType}
                                            </td>
                                            <td className="border border-slate-700 px-1.5 py-1">
                                                <div className="space-y-0.5">
                                                    {row.itemLines.map((line, i) => (
                                                        <div key={i}>{line}</div>
                                                    ))}
                                                    {row.enteredBy && (
                                                        <div className="text-[8px] text-slate-600">
                                                            Entered By: {row.enteredBy}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 break-words">
                                                {row.remarks}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 whitespace-nowrap font-medium">
                                                {row.invNo}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {fmtNum(row.debitSales)}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {fmtNum(row.debitAdj)}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {fmtNum(row.creditCash)}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {fmtNum(row.creditReturn)}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {fmtNum(row.creditAdj)}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                                {row.creditCcReturn > 0 ? fmtNum(row.creditCcReturn) : "0"}
                                            </td>
                                            <td className="border border-slate-700 px-1 py-1 text-right font-bold tabular-nums whitespace-nowrap">
                                                {fmtNum(row.balance)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>

                            <tfoot>
                                <tr
                                    className="font-bold text-slate-950 bg-[#f1f5f9]"
                                    style={{ backgroundColor: "#f1f5f9" }}
                                >
                                    <td colSpan={5} className="border border-slate-800 px-1.5 py-1 text-left">
                                        Grand Total:
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(totals.debitSales)}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(totals.debitAdj)}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(totals.creditCash)}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(totals.creditReturn)}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(totals.creditAdj)}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {totals.creditCcReturn > 0 ? fmtNum(totals.creditCcReturn) : "0"}
                                    </td>
                                    <td className="border border-slate-800 px-1 py-1 text-right tabular-nums whitespace-nowrap">
                                        {fmtNum(closingBalance)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                        </div>

                        {/* Print Footer (Pinned to bottom of A5 page) */}
                        <div className="mt-auto pt-4">
                            <div className="flex items-center justify-between pt-2 border-t border-slate-300 text-[8.5px] text-slate-700">
                                <span>
                                    Printed By <strong className="text-slate-900">{printedBy || "Admin"}</strong>
                                </span>
                                <span>
                                    {storeInfo.name || "MR TECH WORLD"} • {retailerDisplayTitle}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
