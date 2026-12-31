"use client";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
    AlertCircle,
    Barcode,
    Building2,
    Calendar,
    CheckCircle2,
    DollarSign,
    Send,
    Smartphone,
    Truck,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import { getDhakaDateStr } from "@/utils/dhakaDate";

const subscribe = () => () => {};

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const getRecKey = (rec) => String(rec?._id || rec?.returnNo || "");

const splitCostByUnits = (items, totalCost) => {
    const cleanTotal = Math.round(Math.max(0, Number(totalCost) || 0));
    let remPool = cleanTotal;
    let remUnits = items.reduce(
        (sum, r) => sum + Math.max(1, Number(r.pendingQuantity ?? r.quantity) || 1),
        0
    );
    const map = {};
    for (const r of items) {
        const key = getRecKey(r);
        const qty = Math.max(1, Number(r.pendingQuantity ?? r.quantity) || 1);
        if (remPool <= 0 || remUnits <= 0) {
            map[key] = 0;
            continue;
        }
        const share = qty >= remUnits ? remPool : Math.round((remPool * qty) / remUnits);
        map[key] = share;
        remPool = Math.max(0, remPool - share);
        remUnits = Math.max(0, remUnits - qty);
    }
    return map;
};

export default function SendToSupplierModal({
    isOpen,
    onClose,
    initialRecord = null,
    initialRecords = null,
    defaultSupplierId = null,
    onSent,
}) {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const queryClient = useQueryClient();

    const seedRecords = useMemo(() => {
        if (Array.isArray(initialRecords) && initialRecords.length > 0) {
            return initialRecords.filter((r) => r && r.status === "pending_supplier_return");
        }
        if (initialRecord && initialRecord.status === "pending_supplier_return") {
            return [initialRecord];
        }
        return [];
    }, [initialRecord, initialRecords]);

    const initialSupId = useMemo(() => {
        if (defaultSupplierId) return String(defaultSupplierId);
        const firstWithId = seedRecords.find((r) => r?.supplierIdStr || r?.supplierId);
        return firstWithId ? String(firstWithId.supplierIdStr || firstWithId.supplierId) : "";
    }, [defaultSupplierId, seedRecords]);

    const [selectedSupplierId, setSelectedSupplierId] = useState(initialSupId);
    const [selectedKeys, setSelectedKeys] = useState(
        () => new Set(seedRecords.map(getRecKey).filter(Boolean))
    );
    const [sentDate, setSentDate] = useState(() => getDhakaDateStr());
    const [totalSendingCostInput, setTotalSendingCostInput] = useState("");
    const [itemSendingCosts, setItemSendingCosts] = useState({});
    const [note, setNote] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const { data: suppliers = [] } = useQuery({
        queryKey: ["suppliersName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        },
        enabled: isOpen,
    });

    const { data: fetchedPendingRes, isLoading: loadingPending } = useQuery({
        queryKey: ["pending-send-returns", selectedSupplierId || "all"],
        queryFn: async () => {
            const params = new URLSearchParams();
            params.set("status", "pending_supplier_return");
            params.set("limit", "200");
            if (selectedSupplierId) {
                params.set("supplierId", selectedSupplierId);
                params.set("includeUnassigned", "true");
            }
            const { data } = await axiosInstance.get(`/returns?${params.toString()}`);
            return data;
        },
        enabled: isOpen,
    });

    const availableRecords = useMemo(() => {
        const fetched = Array.isArray(fetchedPendingRes?.returns)
            ? fetchedPendingRes.returns
            : [];
        const map = new Map();
        for (const r of seedRecords) {
            const k = getRecKey(r);
            if (k) map.set(k, r);
        }
        for (const r of fetched) {
            if (!r || r.status !== "pending_supplier_return") continue;
            const k = getRecKey(r);
            if (k && !map.has(k)) map.set(k, r);
        }
        return Array.from(map.values());
    }, [seedRecords, fetchedPendingRes]);

    const selectedItems = useMemo(
        () => availableRecords.filter((r) => selectedKeys.has(getRecKey(r))),
        [availableRecords, selectedKeys]
    );

    const allChecked =
        availableRecords.length > 0 && selectedItems.length === availableRecords.length;

    const totalSelectedUnits = useMemo(
        () =>
            selectedItems.reduce(
                (sum, r) => sum + Math.max(1, Number(r.pendingQuantity ?? r.quantity) || 1),
                0
            ),
        [selectedItems]
    );

    const totalClaimValue = useMemo(
        () =>
            selectedItems.reduce(
                (sum, r) =>
                    sum +
                    Math.round(
                        (Number(r.unitPurchasePrice || r.unitCostPrice) || 0) *
                            Math.max(1, Number(r.pendingQuantity ?? r.quantity) || 1)
                    ),
                0
            ),
        [selectedItems]
    );

    const computedTotalSendingCost = useMemo(
        () =>
            selectedItems.reduce(
                (sum, r) => sum + Math.max(0, Math.round(Number(itemSendingCosts[getRecKey(r)]) || 0)),
                0
            ),
        [selectedItems, itemSendingCosts]
    );

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape" && !submitting) onClose?.();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, submitting, onClose]);

    if (!isClient || !isOpen) return null;

    const rebalanceFromTotal = (nextSelectedItems, rawTotalStr) => {
        const parsed = Number(rawTotalStr);
        if (rawTotalStr === "" || !Number.isFinite(parsed) || parsed <= 0) {
            const zeros = {};
            for (const r of nextSelectedItems) zeros[getRecKey(r)] = "";
            setItemSendingCosts(zeros);
            return;
        }
        const splits = splitCostByUnits(nextSelectedItems, parsed);
        const asStrings = {};
        for (const [k, v] of Object.entries(splits)) {
            asStrings[k] = v > 0 ? String(v) : "0";
        }
        setItemSendingCosts(asStrings);
    };

    const handleToggleItem = (rec) => {
        const key = getRecKey(rec);
        const nextSet = new Set(selectedKeys);
        if (nextSet.has(key)) nextSet.delete(key);
        else nextSet.add(key);
        setSelectedKeys(nextSet);
        setErrorMsg("");

        const nextItems = availableRecords.filter((r) => nextSet.has(getRecKey(r)));
        if (totalSendingCostInput !== "") {
            rebalanceFromTotal(nextItems, totalSendingCostInput);
        }
    };

    const handleToggleAll = () => {
        const nextSet = allChecked
            ? new Set()
            : new Set(availableRecords.map(getRecKey).filter(Boolean));
        setSelectedKeys(nextSet);
        setErrorMsg("");

        const nextItems = availableRecords.filter((r) => nextSet.has(getRecKey(r)));
        if (totalSendingCostInput !== "") {
            rebalanceFromTotal(nextItems, totalSendingCostInput);
        }
    };

    const handleTotalCostChange = (val) => {
        setTotalSendingCostInput(val);
        setErrorMsg("");
        rebalanceFromTotal(selectedItems, val);
    };

    const handleItemCostChange = (key, val) => {
        setErrorMsg("");
        setItemSendingCosts((prev) => {
            const next = { ...prev, [key]: val };
            const nextTotal = selectedItems.reduce((sum, r) => {
                const k = getRecKey(r);
                const raw = k === key ? val : next[k];
                const num = Number(raw);
                return sum + (Number.isFinite(num) && num > 0 ? Math.round(num) : 0);
            }, 0);
            setTotalSendingCostInput(nextTotal > 0 ? String(nextTotal) : "");
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setErrorMsg("");

        if (!selectedSupplierId) {
            setErrorMsg("Please select the supplier to send these damaged product(s) to.");
            return;
        }

        if (selectedItems.length === 0) {
            setErrorMsg("Please select at least one pending damaged return item to send.");
            return;
        }

        for (const r of selectedItems) {
            const raw = itemSendingCosts[getRecKey(r)];
            if (raw !== undefined && raw !== "") {
                const parsed = Number(raw);
                if (!Number.isFinite(parsed) || parsed < 0) {
                    setErrorMsg(`Enter a valid non-negative sending cost for ${r.returnNo}.`);
                    return;
                }
            }
        }

        const matchedSupplier = suppliers.find((s) => String(s._id) === String(selectedSupplierId));

        setSubmitting(true);
        try {
            const payload = {
                supplierId: selectedSupplierId,
                supplierName: matchedSupplier?.name || undefined,
                sentDate,
                note: note.trim() || undefined,
                totalSendingCost: computedTotalSendingCost,
                items: selectedItems.map((r) => {
                    const key = getRecKey(r);
                    const raw = itemSendingCosts[key];
                    const parsed = raw !== undefined && raw !== "" ? Math.round(Math.max(0, Number(raw) || 0)) : 0;
                    return {
                        returnId: r._id || r.returnNo,
                        sendingCost: parsed,
                    };
                }),
            };

            const { data } = await axiosInstance.post("/returns/supplier-send", payload);
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to send item(s) to supplier");
            }

            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-send-returns"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
                queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                queryClient.invalidateQueries({ queryKey: ["returnable-purchases"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
            ]);

            toast.success(data?.message || "Sent to supplier successfully");
            await onSent?.(data);
            onClose?.();
        } catch (err) {
            setErrorMsg(
                err?.response?.data?.message ||
                    err?.message ||
                    "Failed to send item(s) to supplier"
            );
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <dialog
            aria-modal="true"
            aria-labelledby="send-to-supplier-title"
            className="modal modal-open modal-middle z-50"
        >
            <div className="modal-box max-w-2xl w-full max-h-[92dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl text-left">
                {/* Header */}
                <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-700 dark:text-indigo-400 shrink-0">
                            <Truck size={19} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3
                                id="send-to-supplier-title"
                                className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                            >
                                Send Damaged Product(s) to Supplier
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Step 2: Dispatch pending damaged items to supplier. Take replacements back later on the New Purchase page.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={submitting}
                        onClick={() => !submitting && onClose?.()}
                        aria-label="Close modal"
                        className="inline-flex items-center justify-center h-8 w-8 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                        {/* Supplier + Sent Date + Total Sending Cost */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                    <Building2 size={13} className="text-indigo-600" />
                                    <span>Supplier <span className="text-rose-500">*</span></span>
                                </label>
                                <select
                                    required
                                    disabled={submitting}
                                    value={selectedSupplierId}
                                    onChange={(e) => {
                                        setSelectedSupplierId(e.target.value);
                                        setErrorMsg("");
                                    }}
                                    className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                >
                                    <option value="">Select Supplier</option>
                                    {suppliers.map((s) => (
                                        <option key={s._id} value={s._id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                    <Calendar size={13} className="text-indigo-600" />
                                    <span>Sent Date</span>
                                </label>
                                <input
                                    type="date"
                                    disabled={submitting}
                                    value={sentDate}
                                    onChange={(e) => setSentDate(e.target.value)}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                    <DollarSign size={13} className="text-amber-600" />
                                    <span>Total Sending Cost (৳)</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    disabled={submitting || selectedItems.length === 0}
                                    value={totalSendingCostInput}
                                    onChange={(e) => handleTotalCostChange(e.target.value)}
                                    placeholder="0 (optional)"
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none tabular-nums"
                                />
                            </div>
                        </div>

                        <p className="text-[11px] text-indigo-800 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3.5 py-2">
                            <strong>Per-Product Sending Cost:</strong> Enter total courier/sending cost above to auto-split across selected products, or edit each item&apos;s individual cost below. Each cost attaches <strong>only to that particular product&apos;s extra cost</strong>.
                        </p>

                        {/* Multi-Product Pending Checklist */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Select Pending Damaged Products ({selectedItems.length}/{availableRecords.length})
                                </span>
                                {availableRecords.length > 1 && (
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={handleToggleAll}
                                        className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                                    >
                                        {allChecked ? "Unselect All" : "Select All"}
                                    </button>
                                )}
                            </div>

                            {loadingPending && availableRecords.length === 0 ? (
                                <div className="py-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
                                    <span className="loading loading-spinner loading-sm text-indigo-600" />
                                    <p className="mt-1">Loading pending returns...</p>
                                </div>
                            ) : availableRecords.length === 0 ? (
                                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl bg-slate-50/60">
                                    No pending damaged returns waiting to be sent for this supplier.
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                    {availableRecords.map((rec) => {
                                        const key = getRecKey(rec);
                                        const checked = selectedKeys.has(key);
                                        const qty = Math.max(1, Number(rec.pendingQuantity ?? rec.quantity) || 1);
                                        const uCost = Number(rec.unitPurchasePrice || rec.unitCostPrice) || 0;
                                        const imeis = Array.isArray(rec.pendingImeis) && rec.pendingImeis.length > 0
                                            ? rec.pendingImeis
                                            : Array.isArray(rec.imeis)
                                              ? rec.imeis
                                              : [];

                                        return (
                                            <div
                                                key={key}
                                                className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                                    checked
                                                        ? "bg-indigo-50/50 border-indigo-300 ring-1 ring-indigo-200"
                                                        : "bg-white border-slate-200 hover:bg-slate-50"
                                                }`}
                                            >
                                                <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                                                    <input
                                                        type="checkbox"
                                                        disabled={submitting}
                                                        checked={checked}
                                                        onChange={() => handleToggleItem(rec)}
                                                        className="checkbox checkbox-xs checkbox-primary mt-0.5 rounded"
                                                    />
                                                    <div className="min-w-0 space-y-1 text-xs">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-mono font-bold text-indigo-700 text-[11px]">
                                                                {rec.returnNo}
                                                            </span>
                                                            <span className="font-bold text-slate-900 truncate">
                                                                {rec.productName}
                                                            </span>
                                                            <span className="text-[11px] text-slate-500">
                                                                ({rec.variantTitle || "Standard"} × {qty})
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                                            <span>Buy Cost: <strong className="font-mono text-slate-700">{fmt(uCost * qty)}</strong></span>
                                                            {imeis.length > 0 ? (
                                                                <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                                    <Smartphone size={10} />
                                                                    {imeis.map((im) => (typeof im === "object" ? im.imei1 : im)).join(", ")}
                                                                </span>
                                                            ) : rec.barcode ? (
                                                                <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                                                                    <Barcode size={10} /> {rec.barcode}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </label>

                                                {checked && (
                                                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                                        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                                            Sending Cost:
                                                        </span>
                                                        <div className="relative w-24">
                                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                                                                ৳
                                                            </span>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="1"
                                                                disabled={submitting}
                                                                value={itemSendingCosts[key] ?? ""}
                                                                onChange={(e) => handleItemCostChange(key, e.target.value)}
                                                                placeholder="0"
                                                                aria-label={`Sending cost for ${rec.returnNo}`}
                                                                className="input input-xs h-7 w-full pl-5 bg-white border-indigo-300 rounded-lg text-xs font-bold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Courier / Handover Note */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Courier / Handover Note <span className="text-slate-400 font-normal">(optional)</span>
                            </label>
                            <textarea
                                rows={2}
                                disabled={submitting}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="e.g. Sent via Sundarban Courier #CN-4582, or handed over to supplier representative..."
                                className="textarea w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {errorMsg && (
                            <p
                                role="alert"
                                className="flex items-center gap-1.5 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
                            >
                                <AlertCircle size={14} className="shrink-0" />
                                <span>{errorMsg}</span>
                            </p>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 shrink-0">
                        <div className="text-xs text-slate-600 space-x-3 tabular-nums">
                            <span>
                                Units: <strong className="text-slate-900">{totalSelectedUnits}</strong>
                            </span>
                            <span>
                                Value: <strong className="text-slate-900">{fmt(totalClaimValue)}</strong>
                            </span>
                            {computedTotalSendingCost > 0 && (
                                <span className="text-amber-700 font-semibold">
                                    Sending Cost: {fmt(computedTotalSendingCost)}
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2.5 ml-auto">
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => onClose?.()}
                                className="btn btn-sm h-9 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting || selectedItems.length === 0 || !selectedSupplierId}
                                className="btn btn-sm h-9 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white border-none font-semibold gap-1.5 cursor-pointer"
                            >
                                {submitting ? (
                                    <>
                                        <span className="loading loading-spinner loading-xs" />
                                        <span>Sending...</span>
                                    </>
                                ) : (
                                    <>
                                        <Send size={14} />
                                        <span>
                                            Confirm Send ({selectedItems.length})
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </dialog>,
        document.body
    );
}
