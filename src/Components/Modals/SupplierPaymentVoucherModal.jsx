"use client";
import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { format } from "date-fns";
import { ExternalLink, Printer, Receipt, User, Wallet, X } from "lucide-react";

const subscribe = () => () => {};

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const formatDateTimeSafe = (val) => {
    if (!val) return "—";
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return String(val);
        return format(dt, "dd MMM yyyy, hh:mm a");
    } catch {
        return String(val);
    }
};

const escapeHtml = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

export const getPaymentTypeMeta = (type) => {
    switch (type) {
        case "due_payment_fifo":
            return {
                label: "FIFO Due Settlement",
                cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70",
            };
        case "due_payment_single":
            return {
                label: "Invoice Due Payment",
                cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
            };
        case "initial_purchase_payment":
            return {
                label: "Initial Purchase Payment",
                cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
            };
        default:
            return {
                label: "Supplier Payment",
                cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
            };
    }
};

const SupplierPaymentVoucherModal = ({ isOpen, onClose, voucher }) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isClient || !isOpen || !voucher) return null;

    const allocations = Array.isArray(voucher.allocations) ? voucher.allocations : [];
    const typeMeta = getPaymentTypeMeta(voucher.type);
    const hasDueSnapshot =
        voucher.supplierDueBefore !== undefined &&
        voucher.supplierDueBefore !== null &&
        voucher.supplierDueAfter !== undefined &&
        voucher.supplierDueAfter !== null;
    const paidByName = voucher.paidBy?.name || "System";

    const handlePrint = () => {
        const win = window.open("", "_blank", "width=820,height=780");
        if (!win) return;

        const rowsHtml =
            allocations.length > 0
                ? allocations
                      .map((alloc) => {
                          const inv = alloc.invoiceNo
                              ? `#${alloc.invoiceNo}`
                              : `PO-${String(alloc.purchaseId || "").slice(-6).toUpperCase()}`;
                          const dBefore =
                              alloc.dueBefore !== undefined && alloc.dueBefore !== null
                                  ? fmt(alloc.dueBefore)
                                  : "—";
                          const dAfter =
                              alloc.dueAfter !== undefined && alloc.dueAfter !== null
                                  ? fmt(alloc.dueAfter)
                                  : "—";
                          return `
                            <tr>
                                <td class="mono">${escapeHtml(inv)}</td>
                                <td>${escapeHtml(alloc.productName || "Product")}</td>
                                <td class="mono">${escapeHtml(alloc.paymentId || "—")}</td>
                                <td class="right mono">${escapeHtml(dBefore)}</td>
                                <td class="right mono bold">${escapeHtml(fmt(alloc.amountPaid))}</td>
                                <td class="right mono">${escapeHtml(dAfter)}</td>
                            </tr>
                          `;
                      })
                      .join("")
                : `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:12px;">No invoice breakdown recorded</td></tr>`;

        const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Supplier Payment Voucher - ${escapeHtml(voucher.voucherNo || "")}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 28px; font-size: 13px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
  .brand h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
  .brand p { margin: 3px 0 0; color: #475569; font-size: 12px; }
  .voucher-meta { text-align: right; }
  .voucher-no { font-family: ui-monospace, monospace; font-size: 16px; font-weight: 800; color: #047857; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; }
  .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
  .box-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; margin-bottom: 6px; }
  .row { display: flex; justify-content: space-between; margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 12px; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
  .right { text-align: right; }
  .mono { font-family: ui-monospace, monospace; }
  .bold { font-weight: 700; }
  .total-banner { margin-top: 16px; padding: 12px 16px; border-radius: 8px; background: #ecfdf5; border: 1px solid #a7f3d0; display: flex; justify-content: space-between; align-items: center; }
  .total-banner .amt { font-size: 18px; font-weight: 800; color: #047857; font-family: ui-monospace, monospace; }
  .note-box { margin-top: 12px; padding: 10px 12px; border: 1px dashed #cbd5e1; border-radius: 6px; color: #334155; font-size: 12px; }
  .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 56px; }
  .sig-line { border-top: 1px solid #475569; padding-top: 6px; text-align: center; font-size: 11px; color: #475569; }
  @media print { body { margin: 14px; } }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>Mr. Tech World</h1>
      <p>Supplier Payment Voucher</p>
    </div>
    <div class="voucher-meta">
      <div class="voucher-no">${escapeHtml(voucher.voucherNo || "—")}</div>
      <div style="color:#475569;margin-top:4px;">${escapeHtml(formatDateTimeSafe(voucher.paymentDate || voucher.createdAt))}</div>
      <div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(typeMeta.label)}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="box-title">Paid To (Supplier)</div>
      <div style="font-weight:700;font-size:14px;">${escapeHtml(voucher.supplierName || "Wholesale Vendor")}</div>
      ${voucher.supplierPhone ? `<div class="mono" style="color:#475569;margin-top:3px;">Phone: ${escapeHtml(voucher.supplierPhone)}</div>` : ""}
    </div>
    <div class="box">
      <div class="box-title">Payment Details</div>
      <div class="row"><span>Method</span><strong>${escapeHtml(voucher.paymentMethod || "Cash")}</strong></div>
      <div class="row"><span>Recorded By</span><strong>${escapeHtml(paidByName)}</strong></div>
      ${
          hasDueSnapshot
              ? `<div class="row"><span>Supplier Due</span><span class="mono">${escapeHtml(fmt(voucher.supplierDueBefore))} &rarr; <strong>${escapeHtml(fmt(voucher.supplierDueAfter))}</strong></span></div>`
              : ""
      }
    </div>
  </div>

  <div class="box-title">Invoice Allocations</div>
  <table>
    <thead>
      <tr>
        <th>Invoice #</th>
        <th>Product</th>
        <th>Payment ID</th>
        <th class="right">Due Before</th>
        <th class="right">Paid</th>
        <th class="right">Due After</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="total-banner">
    <span class="bold">Total Amount Paid</span>
    <span class="amt">${escapeHtml(fmt(voucher.totalAmount))}</span>
  </div>

  ${voucher.note ? `<div class="note-box"><strong>Note / Reference:</strong> ${escapeHtml(voucher.note)}</div>` : ""}

  <div class="sigs">
    <div class="sig-line">Authorized Signature (${escapeHtml(paidByName)})</div>
    <div class="sig-line">Supplier / Receiver Signature</div>
  </div>

  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`;

        win.document.open();
        win.document.write(html);
        win.document.close();
    };

    return createPortal(
        <dialog
            className="modal modal-open modal-middle z-50"
            aria-labelledby="supplier-voucher-modal-title"
        >
            <div className="modal-box max-w-2xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl text-left max-h-[92vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={() => onClose?.()}
                    aria-label="Close voucher modal"
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer"
                >
                    <X size={18} aria-hidden="true" />
                </button>

                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-5 pr-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                            <Receipt size={19} aria-hidden="true" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h3
                                    id="supplier-voucher-modal-title"
                                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                                >
                                    Payment Voucher
                                </h3>
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono text-xs font-bold">
                                    {voucher.voucherNo || "—"}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${typeMeta.cls}`}>
                                    {typeMeta.label}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {formatDateTimeSafe(voucher.paymentDate || voucher.createdAt)}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handlePrint}
                        className="btn btn-sm h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white border-none text-xs font-semibold gap-1.5 cursor-pointer"
                    >
                        <Printer size={13} aria-hidden="true" />
                        <span>Print Voucher</span>
                    </button>
                </div>

                {/* Supplier & Payment Context */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 rounded-xl p-3.5 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Paid To Supplier
                        </span>
                        <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                            {voucher.supplierId ? (
                                <Link
                                    href={`/supplier/${voucher.supplierId}`}
                                    onClick={() => onClose?.()}
                                    className="hover:text-blue-600 inline-flex items-center gap-1"
                                >
                                    <span>{voucher.supplierName || "Wholesale Vendor"}</span>
                                    <ExternalLink size={12} />
                                </Link>
                            ) : (
                                <span>{voucher.supplierName || "Wholesale Vendor"}</span>
                            )}
                        </div>
                        {voucher.supplierPhone && (
                            <p className="font-mono text-slate-500 dark:text-slate-400">
                                Phone: {voucher.supplierPhone}
                            </p>
                        )}
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 rounded-xl p-3.5 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Settlement Info
                        </span>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Method</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {voucher.paymentMethod || "Cash"}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                                <User size={11} /> Recorded By
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {paidByName}
                            </span>
                        </div>
                        {hasDueSnapshot && (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-700">
                                <span className="text-slate-500 dark:text-slate-400">Supplier Due</span>
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                                    {fmt(voucher.supplierDueBefore)} →{" "}
                                    <span className={Number(voucher.supplierDueAfter) === 0 ? "text-emerald-600" : "text-rose-600"}>
                                        {fmt(voucher.supplierDueAfter)}
                                    </span>
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Total Paid Banner */}
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 mb-4 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Wallet size={14} /> Total Amount Paid
                    </span>
                    <span className="text-lg font-extrabold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {fmt(voucher.totalAmount)}
                    </span>
                </div>

                {/* Allocations Breakdown */}
                <div className="border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden mb-4">
                    <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Invoice Allocations ({allocations.length})
                    </div>
                    <div className="overflow-x-auto">
                        <table className="table table-xs w-full text-xs">
                            <thead>
                                <tr className="bg-slate-50/60 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                                    <th>Invoice #</th>
                                    <th>Product</th>
                                    <th>Payment ID</th>
                                    <th className="text-right">Due Before</th>
                                    <th className="text-right">Paid</th>
                                    <th className="text-right">Due After</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {allocations.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="text-center py-4 text-slate-400">
                                            No invoice breakdown recorded.
                                        </td>
                                    </tr>
                                ) : (
                                    allocations.map((alloc, idx) => (
                                        <tr key={`${alloc.purchaseId || idx}-${alloc.paymentId || idx}`}>
                                            <td className="font-mono font-bold">
                                                {alloc.purchaseId ? (
                                                    <Link
                                                        href={`/purchase/${alloc.purchaseId}`}
                                                        onClick={() => onClose?.()}
                                                        className="text-blue-600 hover:underline inline-flex items-center gap-1"
                                                    >
                                                        <span>
                                                            {alloc.invoiceNo
                                                                ? `#${alloc.invoiceNo}`
                                                                : `PO-${String(alloc.purchaseId).slice(-6).toUpperCase()}`}
                                                        </span>
                                                        <ExternalLink size={10} />
                                                    </Link>
                                                ) : (
                                                    <span>{alloc.invoiceNo ? `#${alloc.invoiceNo}` : "—"}</span>
                                                )}
                                            </td>
                                            <td className="font-medium text-slate-800 dark:text-slate-200">
                                                {alloc.productName || "—"}
                                            </td>
                                            <td className="font-mono text-slate-500 dark:text-slate-400">
                                                {alloc.paymentId || "—"}
                                            </td>
                                            <td className="text-right font-mono tabular-nums text-slate-500">
                                                {alloc.dueBefore !== undefined && alloc.dueBefore !== null
                                                    ? fmt(alloc.dueBefore)
                                                    : "—"}
                                            </td>
                                            <td className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                {fmt(alloc.amountPaid)}
                                            </td>
                                            <td className="text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                                {alloc.dueAfter !== undefined && alloc.dueAfter !== null
                                                    ? fmt(alloc.dueAfter)
                                                    : "—"}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {voucher.note && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">Note: </span>
                        {voucher.note}
                    </div>
                )}
            </div>
            <div
                className="modal-backdrop bg-slate-900/50 backdrop-blur-[2px]"
                onClick={() => onClose?.()}
            />
        </dialog>,
        document.body
    );
};

export default SupplierPaymentVoucherModal;
