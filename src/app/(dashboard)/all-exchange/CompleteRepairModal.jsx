"use client";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import axiosInstance from "@/app/lib/axiosInstance";
import toast from "react-hot-toast";
import { X, Wrench, CheckCircle2, AlertTriangle } from "lucide-react";

const CompleteRepairModal = ({ exchange, isOpen, onClose, onCompleted }) => {
    const [submitting, setSubmitting] = useState(false);
    const [repairCost, setRepairCost] = useState(() => String(exchange?.repairCost ?? 0));
    const [targetResalePrice, setTargetResalePrice] = useState(() =>
        Number(exchange?.targetResalePrice) > 0 && exchange?.isResalePriceSet !== false
            ? String(exchange.targetResalePrice)
            : ""
    );
    const [hasDeviceIssues, setHasDeviceIssues] = useState(() => Boolean(exchange?.hasDeviceIssues));
    const [deviceIssuesDetails, setDeviceIssuesDetails] = useState(() => exchange?.deviceIssuesDetails || "");

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !exchange) return null;

    const exchangeValue = Number(exchange.exchangeValue) || 0;
    const numericRepairCost = Math.max(0, Number(repairCost) || 0);
    const numericResale = Math.max(0, Number(targetResalePrice) || 0);
    const totalInvestment = exchangeValue + numericRepairCost;
    const expectedProfit = numericResale > 0 ? numericResale - totalInvestment : 0;
    const isSellingAtLoss = numericResale > 0 && numericResale < totalInvestment;

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (numericResale <= 0) {
            toast.error("Please enter a valid Target Resale Price (> ৳0) before activating.");
            return;
        }

        const toastId = toast.loading("Activating device for resale...");
        setSubmitting(true);
        try {
            const { data } = await axiosInstance.patch(`/exchanges/${exchange._id}`, {
                repairCost: numericRepairCost,
                targetResalePrice: numericResale,
                hasDeviceIssues,
                deviceIssuesDetails: hasDeviceIssues ? deviceIssuesDetails.trim() : "",
                deviceStatus: "active",
                isPendingRepair: false
            });
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to activate device");
            }
            toast.success("Device marked Ready for Sale (Active)", { id: toastId });
            await onCompleted?.();
            onClose?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to activate device", {
                id: toastId
            });
        } finally {
            setSubmitting(false);
        }
    };

    const modalContent = (
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-lg bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl text-left">
                <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={18} />
                </button>

                {/* Header */}
                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                        <Wrench size={20} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-900">Complete Repair &amp; Activate</h3>
                            <span className="badge badge-sm font-mono bg-blue-50 text-blue-700 border-blue-200 font-bold">
                                {exchange.exchangeNo || exchange.invoiceNo}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Confirm final repair cost and set resale price for{" "}
                            <span className="font-semibold text-slate-700">{exchange.productName}</span> before listing
                            it in POS.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Cost Summary Bar */}
                    <div className="grid grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Exchange Cost</span>
                            <span className="font-mono font-bold text-slate-900 text-sm">
                                ৳{exchangeValue.toLocaleString()}
                            </span>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Total Investment
                            </span>
                            <span className="font-mono font-bold text-teal-700 text-sm">
                                ৳{totalInvestment.toLocaleString()}
                            </span>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                Expected Profit
                            </span>
                            <span
                                className={`font-mono font-bold text-sm ${
                                    numericResale <= 0
                                        ? "text-slate-400"
                                        : expectedProfit >= 0
                                            ? "text-emerald-600"
                                            : "text-rose-600"
                                }`}
                            >
                                {numericResale <= 0
                                    ? "—"
                                    : `${expectedProfit >= 0 ? "+" : ""}৳${expectedProfit.toLocaleString()}`}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Final Repair Cost (৳)
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="any"
                                value={repairCost}
                                onChange={(e) => setRepairCost(e.target.value)}
                                placeholder="0"
                                className="input input-sm h-10 w-full bg-slate-50 border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Target Resale Price (৳) <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="any"
                                required
                                autoFocus
                                value={targetResalePrice}
                                onChange={(e) => setTargetResalePrice(e.target.value)}
                                placeholder="e.g. 25000"
                                className="input input-sm h-10 w-full bg-white border-emerald-400 rounded-xl text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                            />
                        </div>
                    </div>

                    {isSellingAtLoss && (
                        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                            <span>
                                Target resale price (৳{numericResale.toLocaleString()}) is lower than total investment
                                (৳{totalInvestment.toLocaleString()}). You will sell at a loss of ৳
                                {Math.abs(expectedProfit).toLocaleString()}.
                            </span>
                        </div>
                    )}

                    {/* Optional Issue Resolution */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                            <input
                                type="checkbox"
                                checked={hasDeviceIssues}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setHasDeviceIssues(checked);
                                    if (!checked) setDeviceIssuesDetails("");
                                }}
                                className="checkbox checkbox-xs checkbox-error rounded"
                            />
                            <span>Device still has unresolved hardware issues</span>
                        </label>
                        {hasDeviceIssues && (
                            <input
                                type="text"
                                value={deviceIssuesDetails}
                                onChange={(e) => setDeviceIssuesDetails(e.target.value)}
                                placeholder="Remaining issues description..."
                                className="input input-sm h-8 w-full bg-white border-rose-200 rounded-lg text-xs"
                            />
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-xl px-4 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white border-none rounded-xl px-5 gap-1.5 cursor-pointer"
                        >
                            {submitting ? (
                                <>
                                    <span className="loading loading-spinner loading-xs" />
                                    <span>Activating...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={15} />
                                    <span>Activate for Sale</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
            <div className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
        </dialog>
    );

    return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
};

export default CompleteRepairModal;
