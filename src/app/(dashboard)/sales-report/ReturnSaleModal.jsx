"use client";
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addMonths, format } from "date-fns";
import toast from "react-hot-toast";
import {
    AlertCircle,
    Barcode,
    Boxes,
    Building2,
    Check,
    CheckCircle2,
    DollarSign,
    Minus,
    PackageCheck,
    Plus,
    QrCode,
    RefreshCw,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Smartphone,
    Truck,
    X,
} from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";

const subscribe = () => () => {};

const REFUND_METHODS = [
    "Cash",
    "bKash",
    "Nagad",
    "Card",
    "Rocket",
    "Bank Transfer",
    "Others",
];

const REASON_PRESETS = [
    "Defective / Damaged",
    "Warranty Claim",
    "Wrong Item",
    "Changed Mind",
];

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const fmt = (num) => {
    const val = Number(num) || 0;
    return `৳${val.toLocaleString("en-BD", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};

const extractImeiInfo = (im) => {
    if (typeof im === "string") {
        const imei1 = im.trim();
        return imei1 ? { imei1, imei2: "" } : null;
    }
    if (im && typeof im === "object") {
        const imei1 = String(im.imei1 || im.imei || "").trim();
        const imei2 = String(im.imei2 || "").trim();
        return imei1 ? { imei1, imei2 } : null;
    }
    return null;
};

const deriveItemReturnState = (it, idx, saleReturns = []) => {
    const origQty = Math.max(1, Number(it?.quantity) || 1);
    const origImeis = (Array.isArray(it?.imeis) ? it.imeis : [])
        .map(extractImeiInfo)
        .filter(Boolean);

    const hasReturnsArr = Array.isArray(saleReturns) && saleReturns.length > 0;
    let netRefundedQty = 0;
    let replacedQty = 0;
    let allReturnedImeis = [];
    let allReplacementImeis = [];

    if (hasReturnsArr) {
        const sProdId = it?.productId ? String(it.productId) : "";
        const sVarId = String(it?.variantId || "").trim();
        const sBarcode = String(it?.barcode || "").trim().toLowerCase();

        for (const sr of saleReturns) {
            if (!sr) continue;
            const isRep = String(sr.customerAction || "refund").toLowerCase() === "replace";
            const srItems = Array.isArray(sr.items) ? sr.items : [];
            for (const li of srItems) {
                if (!li) continue;
                let matched = false;
                if (Number.isInteger(li.itemIndex)) {
                    matched = li.itemIndex === idx;
                } else {
                    const sameProd = sProdId && String(li.productId || "") === sProdId;
                    const sameVar = sVarId && li.variantId && String(li.variantId).trim() === sVarId;
                    const sameBar = sBarcode && li.barcode && String(li.barcode).trim().toLowerCase() === sBarcode;
                    matched = Boolean(sameProd && (sameVar || sameBar || (!sVarId && !li.variantId)));
                }
                if (!matched) continue;

                const q = Math.max(0, Number(li.quantity) || 0);
                if (isRep) replacedQty += q;
                else netRefundedQty += q;

                const liImeis = (Array.isArray(li.imeis) ? li.imeis : [])
                    .map(extractImeiInfo)
                    .filter(Boolean);
                allReturnedImeis.push(...liImeis);

                if (isRep) {
                    const liRepImeis = (Array.isArray(li.replacementImeis) ? li.replacementImeis : [])
                        .map(extractImeiInfo)
                        .filter(Boolean);
                    allReplacementImeis.push(...liRepImeis);
                }
            }
        }

        if (allReturnedImeis.length === 0 && Array.isArray(it?.returnedImeis) && it.returnedImeis.length > 0) {
            allReturnedImeis = it.returnedImeis.map(extractImeiInfo).filter(Boolean);
        }
        if (allReplacementImeis.length === 0 && Array.isArray(it?.replacementImeis) && it.replacementImeis.length > 0) {
            allReplacementImeis = it.replacementImeis.map(extractImeiInfo).filter(Boolean);
        }
    } else {
        allReturnedImeis = (Array.isArray(it?.returnedImeis) ? it.returnedImeis : [])
            .map(extractImeiInfo)
            .filter(Boolean);
        allReplacementImeis = (Array.isArray(it?.replacementImeis) ? it.replacementImeis : [])
            .map(extractImeiInfo)
            .filter(Boolean);

        if (it?.replacedQuantity !== undefined && it?.replacedQuantity !== null) {
            replacedQty = Math.max(0, Number(it.replacedQuantity) || 0);
            netRefundedQty = Math.max(0, Number(it.returnedQuantity) || 0);
        } else if (String(it?.lastCustomerAction || "").toLowerCase() === "replace") {
            replacedQty = allReplacementImeis.length > 0
                ? allReplacementImeis.length
                : Math.max(0, Number(it.returnedQuantity) || 0);
            netRefundedQty = Math.max(0, (Number(it.returnedQuantity) || 0) - replacedQty);
        } else {
            replacedQty = allReplacementImeis.length;
            netRefundedQty = Math.max(0, Number(it.returnedQuantity) || 0);
        }
    }

    const returnableQty = Math.max(0, origQty - netRefundedQty);

    const issuedSeq = [
        ...origImeis.map((im) => ({ ...im, isReplacementUnit: false, replacementRound: 0 })),
        ...allReplacementImeis.map((im, i) => ({ ...im, isReplacementUnit: true, replacementRound: i + 1 })),
    ];

    const remReturnedCounts = new Map();
    for (const ri of allReturnedImeis) {
        const key = ri.imei1.toLowerCase();
        remReturnedCounts.set(key, (remReturnedCounts.get(key) || 0) + 1);
    }

    const imeis = issuedSeq.map((im) => {
        const key = im.imei1.toLowerCase();
        const rem = remReturnedCounts.get(key) || 0;
        if (rem > 0) {
            remReturnedCounts.set(key, rem - 1);
            return { ...im, isAlreadyReturned: true };
        }
        return { ...im, isAlreadyReturned: false };
    });

    const availableImeis = imeis.filter((im) => !im.isAlreadyReturned);

    return {
        origQty,
        netRefundedQty,
        replacedQty,
        returnableQty,
        imeis,
        availableImeis,
        isImeiTracked: imeis.length > 0,
    };
};

const buildInitialSelection = (sale) => {
    const items = Array.isArray(sale?.items) ? sale.items : [];
    const saleReturns = Array.isArray(sale?.returns) ? sale.returns : [];
    const next = {};
    items.forEach((it, idx) => {
        const state = deriveItemReturnState(it, idx, saleReturns);
        next[idx] = {
            qty: 0,
            imeis: [],
            replacementImeis: [],
            returnableQty: state.returnableQty,
            isImeiTracked: state.isImeiTracked,
            availableImeis: state.availableImeis,
        };
    });
    return next;
};

export default function ReturnSaleModal({ sale, isOpen, onClose, onReturned }) {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const queryClient = useQueryClient();
    const scanInputRef = useRef(null);

    const [selections, setSelections] = useState(() => buildInitialSelection(sale));
    const [scanCode, setScanCode] = useState("");
    const [scanFeedback, setScanFeedback] = useState(null);

    // 'refund' | 'replace'
    const [customerAction, setCustomerAction] = useState("refund");
    const [manualRefund, setManualRefund] = useState(null);
    const [refundMethod, setRefundMethod] = useState(() => {
        const initial = String(sale?.paymentMethod || "").trim();
        const match = REFUND_METHODS.find((m) => m.toLowerCase() === initial.toLowerCase());
        return match || "Cash";
    });

    // Damage disposition checkboxes:
    // 'restocked' (neither checked) | 'pending_supplier_return' (box 1) | 'damaged_loss' (box 2)
    const [disposition, setDisposition] = useState("restocked");
    const [replacementScanInput, setReplacementScanInput] = useState("");

    const [reason, setReason] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Fetch live warehouse stock, replacement IMEIs, and origin supplier context
    const { data: returnContext } = useQuery({
        queryKey: ["sale-return-context", sale?._id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(
                `/sales/${encodeURIComponent(sale._id)}/return-context`
            );
            return data;
        },
        enabled: Boolean(isOpen && sale?._id),
    });

    const contextByIndex = useMemo(() => {
        const map = new Map();
        for (const ctx of returnContext?.items || []) {
            map.set(ctx.itemIndex, ctx);
        }
        return map;
    }, [returnContext]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) {
                onClose?.();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, submitting, onClose]);

    const itemRows = useMemo(() => {
        const items = Array.isArray(sale?.items) ? sale.items : [];
        const rawSaleDate = sale?.createdAt || sale?.saleDate;
        const saleDateObj = rawSaleDate ? new Date(rawSaleDate) : null;
        const hasValidSaleDate = Boolean(saleDateObj && !Number.isNaN(saleDateObj.getTime()));
        const now = new Date();

        return items.map((it, idx) => {
            const retState = deriveItemReturnState(it, idx, sale?.returns);
            const origQty = retState.origQty;
            const alreadyRet = retState.netRefundedQty;
            const replacedQty = retState.replacedQty;
            const returnableQty = retState.returnableQty;
            const unitPrice =
                Number(it?.unitPrice) || round2((Number(it?.total) || 0) / origQty);

            const warrantyMonths = Math.max(0, Math.round(Number(it?.warranty) || 0));
            let warrantyExpiry = null;
            let warrantyStatus = "none"; // "active" | "expired" | "unknown" | "none"
            if (warrantyMonths > 0) {
                if (hasValidSaleDate) {
                    warrantyExpiry = addMonths(saleDateObj, warrantyMonths);
                    warrantyStatus = warrantyExpiry >= now ? "active" : "expired";
                } else {
                    warrantyStatus = "unknown";
                }
            }

            const ctx = contextByIndex.get(idx);
            const barcode = String(it?.barcode || ctx?.barcode || "").trim();

            return {
                idx,
                item: it,
                ctx,
                barcode,
                origQty,
                alreadyRet,
                netRefundedQty: alreadyRet,
                replacedQty,
                returnableQty,
                unitPrice,
                warrantyMonths,
                warrantyExpiry,
                warrantyStatus,
                imeis: retState.imeis,
                isImeiTracked: retState.isImeiTracked,
                availableReplacementStock: Number(ctx?.availableStock) || 0,
                availableReplacementImeis: Array.isArray(ctx?.availableReplacementImeis)
                    ? ctx.availableReplacementImeis
                    : [],
            };
        });
    }, [sale, contextByIndex]);

    const totalReturnableUnits = useMemo(
        () => itemRows.reduce((sum, r) => sum + r.returnableQty, 0),
        [itemRows]
    );

    const selectedUnits = useMemo(
        () =>
            itemRows.reduce((sum, r) => {
                const sel = selections[r.idx];
                return sum + (sel ? Math.max(0, Number(sel.qty) || 0) : 0);
            }, 0),
        [itemRows, selections]
    );

    const allRemainingSelected =
        totalReturnableUnits > 0 && selectedUnits === totalReturnableUnits;

    const selectedItemRows = itemRows.filter((r) => (selections[r.idx]?.qty || 0) > 0);

    const totalPayable = round2(Math.max(0, Number(sale?.totalPayable) || 0));
    const deliveryFee = round2(Math.max(0, Number(sale?.deliveryFee) || 0));
    const existingRefund = round2(Math.max(0, Number(sale?.refundAmount) || 0));
    const existingCashRefunded = round2(Math.max(0, Number(sale?.cashRefunded) || 0));
    const netMerchPayable = round2(Math.max(0, totalPayable - deliveryFee));
    const remainingInvoiceCredit = round2(Math.max(0, netMerchPayable - existingRefund));
    const currentDue = round2(Math.max(0, Number(sale?.dueAmount) || 0));
    const currentPaid = round2(Math.max(0, Number(sale?.paidAmount) || 0));

    // Separate clean whole-Taka prorated default from maximum allowed credit (matching backend)
    const {
        selectedGrossTotal,
        proratedSelectedAmount,
        maxAllowedSelectedCredit,
    } = useMemo(() => {
        if (selectedUnits <= 0) {
            return {
                selectedGrossTotal: 0,
                proratedSelectedAmount: 0,
                maxAllowedSelectedCredit: 0,
            };
        }
        const calcGross = itemRows.reduce((sum, r) => sum + r.unitPrice * r.origQty, 0);
        const invoiceSubtotal = Number(sale?.subtotal) > 0 ? Number(sale.subtotal) : calcGross;
        const grossTotal = round2(
            itemRows.reduce((sum, r) => {
                const q = Math.max(0, Number(selections[r.idx]?.qty) || 0);
                return sum + r.unitPrice * q;
            }, 0)
        );

        if (allRemainingSelected) {
            return {
                selectedGrossTotal: grossTotal,
                proratedSelectedAmount: remainingInvoiceCredit,
                maxAllowedSelectedCredit: remainingInvoiceCredit,
            };
        }

        const ratio = invoiceSubtotal > 0 ? Math.min(1, grossTotal / invoiceSubtotal) : 0;
        const prorated = Math.min(
            remainingInvoiceCredit,
            Math.max(0, Math.round(netMerchPayable * ratio))
        );
        const maxAllowed = round2(
            Math.min(
                remainingInvoiceCredit,
                Math.max(prorated, Math.min(remainingInvoiceCredit, grossTotal))
            )
        );

        return {
            selectedGrossTotal: grossTotal,
            proratedSelectedAmount: prorated,
            maxAllowedSelectedCredit: maxAllowed,
        };
    }, [
        selectedUnits,
        allRemainingSelected,
        remainingInvoiceCredit,
        netMerchPayable,
        itemRows,
        sale,
        selections,
    ]);

    if (!isClient || !isOpen || !sale) return null;

    const dueAdjusted =
        customerAction === "replace"
            ? 0
            : round2(Math.min(currentDue, proratedSelectedAmount));
    const maxCashAvailable = round2(Math.max(0, currentPaid - existingCashRefunded));
    const defaultCashRefund =
        customerAction === "replace"
            ? 0
            : round2(
                  Math.min(
                      maxCashAvailable,
                      Math.max(0, proratedSelectedAmount - dueAdjusted)
                  )
              );
    const maxCashRefund =
        customerAction === "replace"
            ? 0
            : round2(
                  Math.min(
                      maxCashAvailable,
                      Math.max(0, maxAllowedSelectedCredit - dueAdjusted)
                  )
              );

    const effectiveRefundValue =
        customerAction === "replace"
            ? "0"
            : manualRefund !== null
              ? manualRefund
              : String(defaultCashRefund);

    const cashRefund =
        customerAction === "replace"
            ? 0
            : round2(
                  Math.min(
                      maxCashRefund,
                      Math.max(0, Number(effectiveRefundValue) || 0)
                  )
              );
    const dueAfterReturn = round2(Math.max(0, currentDue - dueAdjusted));

    const updateItemQty = (idx, nextQty, maxQty) => {
        setErrorMsg("");
        setManualRefund(null);
        const clamped = Math.max(0, Math.min(maxQty, Math.floor(Number(nextQty) || 0)));
        setSelections((prev) => {
            const cur = prev[idx] || {};
            return {
                ...prev,
                [idx]: {
                    ...cur,
                    qty: clamped,
                    replacementImeis: (cur.replacementImeis || []).slice(0, clamped),
                },
            };
        });
    };

    const toggleImeiSelection = (idx, imObj) => {
        setErrorMsg("");
        setManualRefund(null);
        setSelections((prev) => {
            const cur = prev[idx] || { imeis: [], replacementImeis: [] };
            const curList = Array.isArray(cur.imeis) ? cur.imeis : [];
            const exists = curList.some(
                (x) => x.imei1.toLowerCase() === imObj.imei1.toLowerCase()
            );
            const nextImeis = exists
                ? curList.filter((x) => x.imei1.toLowerCase() !== imObj.imei1.toLowerCase())
                : [...curList, { imei1: imObj.imei1, imei2: imObj.imei2 }];
            return {
                ...prev,
                [idx]: {
                    ...cur,
                    imeis: nextImeis,
                    qty: nextImeis.length,
                    replacementImeis: (cur.replacementImeis || []).slice(0, nextImeis.length),
                },
            };
        });
    };

    const toggleReplacementImei = (idx, imObj, maxNeeded) => {
        setErrorMsg("");
        setSelections((prev) => {
            const cur = prev[idx] || { replacementImeis: [] };
            const curRep = Array.isArray(cur.replacementImeis) ? cur.replacementImeis : [];
            const exists = curRep.some(
                (x) => x.imei1.toLowerCase() === imObj.imei1.toLowerCase()
            );
            if (exists) {
                return {
                    ...prev,
                    [idx]: {
                        ...cur,
                        replacementImeis: curRep.filter(
                            (x) => x.imei1.toLowerCase() !== imObj.imei1.toLowerCase()
                        ),
                    },
                };
            }
            if (curRep.length >= maxNeeded) {
                return prev;
            }
            return {
                ...prev,
                [idx]: {
                    ...cur,
                    replacementImeis: [...curRep, { imei1: imObj.imei1, imei2: imObj.imei2 }],
                },
            };
        });
    };

    const handleProductCardClick = (row) => {
        if (submitting || row.returnableQty <= 0) return;
        const sel = selections[row.idx] || { qty: 0, imeis: [] };
        if (row.isImeiTracked) {
            const available = row.imeis.filter((im) => !im.isAlreadyReturned);
            const shouldSelectAll = sel.qty < available.length;
            setErrorMsg("");
            setManualRefund(null);
            setSelections((prev) => ({
                ...prev,
                [row.idx]: {
                    ...(prev[row.idx] || {}),
                    qty: shouldSelectAll ? available.length : 0,
                    imeis: shouldSelectAll
                        ? available.map((im) => ({ imei1: im.imei1, imei2: im.imei2 }))
                        : [],
                    replacementImeis: shouldSelectAll
                        ? (prev[row.idx]?.replacementImeis || []).slice(0, available.length)
                        : [],
                },
            }));
        } else {
            updateItemQty(row.idx, sel.qty > 0 ? 0 : 1, row.returnableQty);
        }
    };

    const handleToggleAllRemaining = () => {
        setErrorMsg("");
        setManualRefund(null);

        if (allRemainingSelected) {
            setSelections(buildInitialSelection(sale));
            return;
        }

        const next = {};
        for (const r of itemRows) {
            const available = r.imeis.filter((im) => !im.isAlreadyReturned);
            next[r.idx] = {
                qty: r.isImeiTracked ? available.length : r.returnableQty,
                imeis: r.isImeiTracked
                    ? available.map((im) => ({ imei1: im.imei1, imei2: im.imei2 }))
                    : [],
                replacementImeis: [],
                returnableQty: r.returnableQty,
                isImeiTracked: r.isImeiTracked,
                availableImeis: available,
            };
        }
        setSelections(next);
    };

    // Barcode / IMEI quick scanner handler for selecting items on this invoice
    const handleScanSelect = (rawVal) => {
        const code = String(rawVal ?? scanCode).trim();
        if (!code) return;
        const lower = code.toLowerCase();
        setErrorMsg("");

        // 1. Exact IMEI match across invoice items
        for (const row of itemRows) {
            if (!row.isImeiTracked || row.returnableQty <= 0) continue;
            const foundImei = row.imeis.find(
                (im) =>
                    im.imei1.toLowerCase() === lower ||
                    (im.imei2 && im.imei2.toLowerCase() === lower)
            );
            if (foundImei) {
                if (foundImei.isAlreadyReturned) {
                    setScanFeedback({
                        type: "error",
                        text: `IMEI ${foundImei.imei1} was already returned earlier.`,
                    });
                    setScanCode("");
                    return;
                }
                const alreadyPicked = (selections[row.idx]?.imeis || []).some(
                    (x) => x.imei1.toLowerCase() === foundImei.imei1.toLowerCase()
                );
                if (alreadyPicked) {
                    setScanFeedback({
                        type: "warn",
                        text: `IMEI ${foundImei.imei1} is already selected.`,
                    });
                } else {
                    toggleImeiSelection(row.idx, foundImei);
                    setScanFeedback({
                        type: "ok",
                        text: `Selected ${row.item?.name || "Product"} — IMEI ${foundImei.imei1}`,
                    });
                }
                setScanCode("");
                return;
            }
        }

        // 2. Barcode match across invoice items
        const barcodeMatches = itemRows.filter(
            (r) => r.returnableQty > 0 && r.barcode && r.barcode.toLowerCase() === lower
        );
        if (barcodeMatches.length > 0) {
            const target = barcodeMatches[0];
            if (!target.isImeiTracked) {
                const curQty = Number(selections[target.idx]?.qty) || 0;
                if (curQty >= target.returnableQty) {
                    setScanFeedback({
                        type: "warn",
                        text: `Max returnable quantity (${target.returnableQty}) already selected for ${target.item?.name}.`,
                    });
                } else {
                    updateItemQty(target.idx, curQty + 1, target.returnableQty);
                    setScanFeedback({
                        type: "ok",
                        text: `Selected ${target.item?.name} (${curQty + 1}/${target.returnableQty})`,
                    });
                }
            } else {
                const available = target.imeis.filter((im) => !im.isAlreadyReturned);
                if (available.length === 1) {
                    const only = available[0];
                    const alreadyPicked = (selections[target.idx]?.imeis || []).some(
                        (x) => x.imei1.toLowerCase() === only.imei1.toLowerCase()
                    );
                    if (!alreadyPicked) toggleImeiSelection(target.idx, only);
                    setScanFeedback({
                        type: "ok",
                        text: `Matched ${target.item?.name} — IMEI ${only.imei1}`,
                    });
                } else {
                    setScanFeedback({
                        type: "warn",
                        text: `Barcode matched ${target.item?.name}. Please scan or click the exact IMEI below.`,
                    });
                }
            }
            setScanCode("");
            return;
        }

        setScanFeedback({
            type: "error",
            text: `No returnable product on this invoice matched Barcode/IMEI "${code}".`,
        });
    };

    // Scan replacement IMEI from healthy warehouse stock when customerAction === 'replace'
    const handleReplacementImeiScan = (rawVal) => {
        const code = String(rawVal ?? replacementScanInput).trim();
        if (!code) return;
        const lower = code.toLowerCase();

        for (const row of itemRows) {
            const sel = selections[row.idx];
            if (!sel || sel.qty <= 0) continue;
            const found = row.availableReplacementImeis.find(
                (im) =>
                    im.imei1.toLowerCase() === lower ||
                    (im.imei2 && im.imei2.toLowerCase() === lower)
            );
            if (found) {
                toggleReplacementImei(row.idx, found, sel.qty);
                setReplacementScanInput("");
                toast.success(`Selected replacement IMEI ${found.imei1}`);
                return;
            }
        }
        setErrorMsg(`Replacement IMEI "${code}" not found in healthy stock for selected items.`);
    };

    const handleRefundChange = (e) => {
        setErrorMsg("");
        const val = e.target.value;
        if (val === "") {
            setManualRefund("");
            return;
        }
        const parsed = Number(val);
        if (Number.isNaN(parsed)) return;
        if (parsed < 0) {
            setManualRefund("0");
        } else if (parsed > maxCashRefund) {
            setManualRefund(String(maxCashRefund));
            setErrorMsg(`Cash refund cannot exceed ${fmt(maxCashRefund)}.`);
        } else {
            setManualRefund(val);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const payloadItems = [];
        for (const r of itemRows) {
            const sel = selections[r.idx];
            const q = Math.max(0, Math.floor(Number(sel?.qty) || 0));
            if (q <= 0) continue;

            if (r.isImeiTracked && (sel.imeis || []).length !== q) {
                setErrorMsg(`Please select ${q} returned IMEI(s) for ${r.item?.name || "item"}.`);
                return;
            }

            if (customerAction === "replace") {
                if (r.availableReplacementStock < q) {
                    setErrorMsg(
                        `Not enough healthy stock to replace "${r.item?.name}" (Available: ${r.availableReplacementStock}, Needed: ${q}).`
                    );
                    return;
                }
                const needsRepImei = Boolean(r.isImeiTracked || r.ctx?.hasImei);
                if (needsRepImei && (sel.replacementImeis || []).length !== q) {
                    setErrorMsg(
                        `Select ${q} healthy replacement IMEI(s) from stock for "${r.item?.name}".`
                    );
                    return;
                }
            }

            payloadItems.push({
                itemIndex: r.idx,
                quantity: q,
                ...(r.isImeiTracked ? { imeis: sel.imeis || [] } : {}),
                ...(customerAction === "replace"
                    ? { replacementImeis: sel.replacementImeis || [] }
                    : {}),
            });
        }

        if (payloadItems.length === 0) {
            setErrorMsg("Please select at least one product (via scan or click) first.");
            return;
        }

        let finalRefundAmount = 0;
        if (customerAction === "refund") {
            const parsedManual = Number(effectiveRefundValue);
            if (
                effectiveRefundValue === "" ||
                !Number.isFinite(parsedManual) ||
                parsedManual < 0
            ) {
                setErrorMsg("Enter a valid cash refund amount (৳0 or higher).");
                return;
            }
            if (parsedManual > maxCashRefund + 0.01) {
                setErrorMsg(`Cash refund cannot exceed ${fmt(maxCashRefund)}.`);
                return;
            }
            const finalCashRefund = round2(Math.min(maxCashRefund, parsedManual));
            finalRefundAmount = round2(
                Math.min(maxAllowedSelectedCredit, dueAdjusted + finalCashRefund)
            );
        }

        setErrorMsg("");
        setSubmitting(true);

        try {
            const { data } = await axiosInstance.post(
                `/sales/${encodeURIComponent(sale._id)}/return`,
                {
                    items: payloadItems,
                    customerAction,
                    refundAmount: finalRefundAmount,
                    refundMethod: cashRefund > 0 ? refundMethod : "Cash",
                    disposition,
                    markDamagedReturnToSupplier: disposition === "pending_supplier_return",
                    markDamagedNoSupplierReturn: disposition === "damaged_loss",
                    reason: reason.trim() || undefined,
                }
            );

            if (data?.success === false) {
                throw new Error(data?.message || "Failed to process sale return");
            }

            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["sales-report"] }),
                queryClient.invalidateQueries({ queryKey: ["sale-details"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] }),
            ]);

            await onReturned?.(data);
            onClose?.();
            toast.success(
                data?.message ||
                    (customerAction === "replace"
                        ? `Replaced ${selectedUnits} ${selectedUnits === 1 ? "unit" : "units"}`
                        : `Returned ${selectedUnits} ${selectedUnits === 1 ? "unit" : "units"} (Cash refund: ${fmt(cashRefund)})`)
            );
        } catch (err) {
            setErrorMsg(
                err?.response?.data?.message ||
                    err?.message ||
                    "Failed to process sale return"
            );
        } finally {
            setSubmitting(false);
        }
    };

    const isBox1Checked = disposition === "pending_supplier_return";
    const isBox2Checked = disposition === "damaged_loss";

    return createPortal(
        <dialog
            aria-modal="true"
            aria-labelledby="return-sale-modal-title"
            className="modal modal-open modal-middle z-50"
        >
            <div className="modal-box max-w-2xl w-full max-h-[93dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl text-left">
                {/* ── Header ── */}
                <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                            <RotateCcw size={19} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3
                                    id="return-sale-modal-title"
                                    className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
                                >
                                    Return / Replace Sale Product
                                </h3>
                                {sale.invoiceNo && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {sale.invoiceNo}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {sale.customer?.name || "Walk-In Customer"}
                                {sale.customer?.phone ? ` • ${sale.customer.phone}` : ""}
                                {" • "}Paid {fmt(currentPaid)}
                                {currentDue > 0 ? ` • Due ${fmt(currentDue)}` : ""}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => !submitting && onClose?.()}
                        disabled={submitting}
                        aria-label="Close return sale modal"
                        className="inline-flex items-center justify-center h-9 w-9 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* ── Form ── */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                        {/* ── STEP 1: Select Product via Barcode, IMEI, or Manual Click ── */}
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                    <Boxes size={14} className="text-blue-600" aria-hidden="true" />
                                    <span>
                                        1. Select Product ({selectedUnits}/{totalReturnableUnits} selected)
                                    </span>
                                </span>
                                {totalReturnableUnits > 0 && (
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={handleToggleAllRemaining}
                                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                        {allRemainingSelected ? "Clear Selection" : "Select All"}
                                    </button>
                                )}
                            </div>

                            {/* Barcode / IMEI Quick Scanner Box */}
                            <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 dark:bg-slate-800/70 dark:border-slate-700 p-2.5 space-y-1.5">
                                <div className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                        <QrCode
                                            size={15}
                                            className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-600 pointer-events-none"
                                        />
                                        <input
                                            ref={scanInputRef}
                                            type="text"
                                            disabled={submitting}
                                            value={scanCode}
                                            onChange={(e) => {
                                                setScanCode(e.target.value);
                                                if (scanFeedback) setScanFeedback(null);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    handleScanSelect(e.currentTarget.value);
                                                }
                                            }}
                                            placeholder="Scan or enter Barcode / IMEI and press Enter..."
                                            className="input input-sm h-9 w-full pl-9 pr-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        disabled={submitting || !scanCode.trim()}
                                        onClick={() => handleScanSelect(scanCode)}
                                        className="btn btn-sm h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white border-none text-xs font-semibold cursor-pointer disabled:opacity-40"
                                    >
                                        Match
                                    </button>
                                </div>
                                {scanFeedback && (
                                    <p
                                        className={`text-[11px] font-semibold px-1 ${
                                            scanFeedback.type === "ok"
                                                ? "text-emerald-700"
                                                : scanFeedback.type === "warn"
                                                  ? "text-amber-700"
                                                  : "text-rose-600"
                                        }`}
                                    >
                                        {scanFeedback.text}
                                    </p>
                                )}
                            </div>

                            {/* Visible Clickable Products List */}
                            <div className="space-y-2.5">
                                {itemRows.map((row) => {
                                    const sel = selections[row.idx] || { qty: 0, imeis: [] };
                                    const isFullyReturnedItem = row.returnableQty <= 0;
                                    const isSelected = sel.qty > 0;

                                    return (
                                        <div
                                            key={`${row.item?.productId || "it"}-${row.idx}`}
                                            onClick={() => handleProductCardClick(row)}
                                            className={`rounded-xl border p-3.5 transition-all select-none ${
                                                isFullyReturnedItem
                                                    ? "bg-slate-50/70 dark:bg-slate-800/30 border-slate-200/80 dark:border-slate-800 opacity-60 cursor-not-allowed"
                                                    : isSelected
                                                      ? "bg-amber-50/60 dark:bg-amber-950/25 border-amber-400 dark:border-amber-600 shadow-2xs cursor-pointer"
                                                      : "bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-blue-300 cursor-pointer"
                                            }`}
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div className="flex items-start gap-2.5 min-w-0">
                                                    {!isFullyReturnedItem && (
                                                        <input
                                                            type="checkbox"
                                                            readOnly
                                                            checked={isSelected}
                                                            aria-label={`Select ${row.item?.name || "item"}`}
                                                            className="checkbox checkbox-sm checkbox-warning mt-0.5 rounded pointer-events-none"
                                                        />
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                                                {row.item?.name || "Item"}
                                                            </p>
                                                            {row.item?.variantTitle && (
                                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                                                    {row.item.variantTitle}
                                                                </span>
                                                            )}
                                                            {row.barcode && (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                                                    <Barcode size={10} />
                                                                    {row.barcode}
                                                                </span>
                                                            )}
                                                            {row.warrantyStatus === "active" && row.warrantyExpiry && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                    <ShieldCheck size={11} aria-hidden="true" className="shrink-0" />
                                                                    <span>
                                                                        Under Warranty ({row.warrantyMonths} Mo • until {format(row.warrantyExpiry, "dd MMM yyyy")})
                                                                    </span>
                                                                </span>
                                                            )}
                                                            {row.warrantyStatus === "expired" && row.warrantyExpiry && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                                                    <ShieldAlert size={11} aria-hidden="true" className="shrink-0" />
                                                                    <span>
                                                                        Warranty Expired ({row.warrantyMonths} Mo • {format(row.warrantyExpiry, "dd MMM yyyy")})
                                                                    </span>
                                                                </span>
                                                            )}
                                                            {row.warrantyStatus === "unknown" && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                                                    <ShieldCheck size={11} aria-hidden="true" className="shrink-0" />
                                                                    <span>{row.warrantyMonths} Mo Warranty</span>
                                                                </span>
                                                            )}
                                                            {row.warrantyStatus === "none" && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                                                    No Warranty
                                                                </span>
                                                            )}
                                                            {row.replacedQty > 0 && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                                                                    <RefreshCw size={10} aria-hidden="true" className="shrink-0" />
                                                                    <span>Replaced {row.replacedQty}×</span>
                                                                </span>
                                                            )}
                                                            {isFullyReturnedItem && (
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                                                    Already Returned
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                                            Sold Price: {fmt(row.unitPrice)} • Sold Qty: {row.origQty}
                                                            {row.netRefundedQty > 0 ? ` • Refunded: ${row.netRefundedQty}` : ""}
                                                            {row.replacedQty > 0 ? ` • Replaced: ${row.replacedQty}×` : ""}
                                                            {!isFullyReturnedItem ? ` • Returnable: ${row.returnableQty}` : ""}
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* Quantity Stepper for Barcode / Non-IMEI Products */}
                                                {!row.isImeiTracked && !isFullyReturnedItem && (
                                                    <div
                                                        onClick={(e) => e.stopPropagation()}
                                                        className="flex items-center gap-1.5 self-end sm:self-center shrink-0"
                                                    >
                                                        <button
                                                            type="button"
                                                            aria-label="Decrease return quantity"
                                                            disabled={submitting || sel.qty <= 0}
                                                            onClick={() =>
                                                                updateItemQty(row.idx, sel.qty - 1, row.returnableQty)
                                                            }
                                                            className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Minus size={14} aria-hidden="true" />
                                                        </button>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={row.returnableQty}
                                                            disabled={submitting}
                                                            value={sel.qty}
                                                            onChange={(e) =>
                                                                updateItemQty(row.idx, e.target.value, row.returnableQty)
                                                            }
                                                            className="w-12 h-8 text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            aria-label="Increase return quantity"
                                                            disabled={submitting || sel.qty >= row.returnableQty}
                                                            onClick={() =>
                                                                updateItemQty(row.idx, sel.qty + 1, row.returnableQty)
                                                            }
                                                            className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Plus size={14} aria-hidden="true" />
                                                        </button>
                                                    </div>
                                                )}

                                                {row.isImeiTracked && !isFullyReturnedItem && (
                                                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                                                        {sel.qty} / {row.returnableQty} IMEI selected
                                                    </span>
                                                )}
                                            </div>

                                            {/* IMEI pills for IMEI-tracked items */}
                                            {row.isImeiTracked && (
                                                <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap gap-1.5"
                                                >
                                                    {row.imeis.map((im, imIdx) => {
                                                        const isChecked = (sel.imeis || []).some(
                                                            (x) => x.imei1.toLowerCase() === im.imei1.toLowerCase()
                                                        );
                                                        if (im.isAlreadyReturned) {
                                                            return (
                                                                <span
                                                                    key={`${im.imei1}-${im.replacementRound}-${imIdx}`}
                                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-100 text-[11px] font-mono text-slate-400 line-through"
                                                                >
                                                                    <Smartphone size={12} aria-hidden="true" />
                                                                    <span>{im.imei1}</span>
                                                                    <span className="no-underline text-[10px] font-sans font-semibold text-rose-500">
                                                                        {im.isReplacementUnit ? `Rep #${im.replacementRound} Returned` : "Returned"}
                                                                    </span>
                                                                </span>
                                                            );
                                                        }

                                                        return (
                                                            <button
                                                                key={`${im.imei1}-${im.replacementRound}-${imIdx}`}
                                                                type="button"
                                                                disabled={submitting}
                                                                onClick={() => toggleImeiSelection(row.idx, im)}
                                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                                                    isChecked
                                                                        ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                                                                        : im.isReplacementUnit
                                                                          ? "bg-teal-50/70 text-teal-900 border-teal-300 hover:bg-teal-100"
                                                                          : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-300"
                                                                }`}
                                                            >
                                                                {isChecked ? (
                                                                    <Check size={12} aria-hidden="true" />
                                                                ) : (
                                                                    <Smartphone size={12} aria-hidden="true" className="opacity-70" />
                                                                )}
                                                                <span>{im.imei1}</span>
                                                                {im.imei2 && (
                                                                    <span className="opacity-75 text-[10px]">
                                                                        / {im.imei2}
                                                                    </span>
                                                                )}
                                                                {im.isReplacementUnit && (
                                                                    <span
                                                                        className={`px-1.5 py-0.5 rounded font-sans text-[9px] font-bold ${
                                                                            isChecked
                                                                                ? "bg-white/20 text-white"
                                                                                : "bg-teal-600 text-white"
                                                                        }`}
                                                                    >
                                                                        Rep #{im.replacementRound}
                                                                    </span>
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Expired Warranty Notice when any selected item is past warranty */}
                        {selectedItemRows.some((r) => r.warrantyStatus === "expired") && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
                                <ShieldAlert size={15} className="text-amber-700 shrink-0 mt-0.5" />
                                <span>
                                    <strong>Warranty Expired Notice:</strong> One or more selected item(s) are past their warranty period. You may still proceed if approved by management.
                                </span>
                            </div>
                        )}

                        {/* ── STEP 2: Return (Refund Amount) vs Replace Product ── */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                    2. Settlement Option &amp; Return Amount
                                </span>

                                <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => {
                                            setCustomerAction("refund");
                                            setErrorMsg("");
                                        }}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            customerAction === "refund"
                                                ? "bg-blue-600 text-white shadow-2xs"
                                                : "text-slate-600 hover:text-slate-900"
                                        }`}
                                    >
                                        <DollarSign size={13} />
                                        <span>Return (Refund)</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => {
                                            setCustomerAction("replace");
                                            setErrorMsg("");
                                        }}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            customerAction === "replace"
                                                ? "bg-teal-600 text-white shadow-2xs"
                                                : "text-slate-600 hover:text-slate-900"
                                        }`}
                                    >
                                        <RefreshCw size={13} />
                                        <span>Replace Product</span>
                                    </button>
                                </div>
                            </div>

                            {customerAction === "refund" ? (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <label
                                                    htmlFor="return-credit-amount"
                                                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                                                >
                                                    Cash to Refund (৳)
                                                </label>
                                                {manualRefund !== null && (
                                                    <button
                                                        type="button"
                                                        disabled={submitting}
                                                        onClick={() => {
                                                            setManualRefund(null);
                                                            setErrorMsg("");
                                                        }}
                                                        className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer tabular-nums"
                                                    >
                                                        Reset ({fmt(defaultCashRefund)})
                                                    </button>
                                                )}
                                            </div>
                                            <input
                                                id="return-credit-amount"
                                                type="number"
                                                min="0"
                                                max={maxCashRefund}
                                                step="any"
                                                disabled={submitting || selectedUnits <= 0 || maxCashRefund <= 0}
                                                value={effectiveRefundValue}
                                                onChange={handleRefundChange}
                                                placeholder="0"
                                                className="input input-sm h-10 w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none tabular-nums"
                                            />
                                            <p className="text-[11px] text-slate-500 tabular-nums">
                                                Max cash refundable: {fmt(maxCashRefund)}
                                                {dueAdjusted > 0
                                                    ? ` • ${fmt(dueAdjusted)} due auto-cancelled`
                                                    : ""}
                                            </p>
                                            {Number(sale?.discountAmount) > 0 &&
                                                selectedUnits > 0 &&
                                                !allRemainingSelected &&
                                                proratedSelectedAmount < selectedGrossTotal && (
                                                    <p className="text-[11px] text-slate-500 tabular-nums">
                                                        Item price: {fmt(selectedGrossTotal)} • Prorated after{" "}
                                                        {fmt(sale.discountAmount)} bill discount:{" "}
                                                        {fmt(proratedSelectedAmount)}
                                                    </p>
                                                )}
                                        </div>

                                        {cashRefund > 0 ? (
                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="return-refund-method"
                                                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                                >
                                                    Refund Method
                                                </label>
                                                <select
                                                    id="return-refund-method"
                                                    disabled={submitting}
                                                    value={refundMethod}
                                                    onChange={(e) => setRefundMethod(e.target.value)}
                                                    className="select select-sm h-10 w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                                                >
                                                    {REFUND_METHODS.map((m) => (
                                                        <option key={m} value={m}>
                                                            {m}
                                                        </option>
                                                    ))}
                                                </select>
                                                <p className="text-[11px] text-rose-600 font-semibold tabular-nums">
                                                    Actual payout from drawer: {fmt(cashRefund)}
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="space-y-1.5 flex flex-col justify-center rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 px-3.5 py-2.5 text-xs">
                                                <span className="text-[11px] text-slate-500">
                                                    Settlement Mode
                                                </span>
                                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                                    {dueAdjusted > 0
                                                        ? "Offsets unpaid due (৳0 cash out)"
                                                        : "No cash payout"}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-700 text-xs">
                                        <div>
                                            <span className="text-[11px] text-slate-500 block">
                                                Cash Refund (Dashboard)
                                            </span>
                                            <span className="font-bold text-rose-600 tabular-nums">
                                                {fmt(cashRefund)}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-[11px] text-slate-500 block">
                                                Due Cancelled
                                            </span>
                                            <span className="font-bold text-blue-700 tabular-nums">
                                                {fmt(dueAdjusted)}
                                            </span>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-[11px] text-slate-500 block">
                                                Due After Return
                                            </span>
                                            <span
                                                className={`font-bold tabular-nums ${
                                                    dueAfterReturn === 0
                                                        ? "text-emerald-600"
                                                        : "text-amber-600"
                                                }`}
                                            >
                                                {dueAfterReturn === 0 ? "Settled (৳0)" : fmt(dueAfterReturn)}
                                            </span>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                /* Replace Product Mode */
                                <div className="space-y-3 pt-1">
                                    <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3.5 py-2.5">
                                        <strong>Product Replacement Mode:</strong> Refund amount is{" "}
                                        <strong>৳0</strong>. Healthy replacement unit(s) will be dispatched from live stock.
                                    </p>

                                    {selectedUnits > 0 && (
                                        <div className="space-y-2.5">
                                            {itemRows
                                                .filter((r) => (selections[r.idx]?.qty || 0) > 0)
                                                .map((r) => {
                                                    const sel = selections[r.idx];
                                                    const enoughStock =
                                                        r.availableReplacementStock >= sel.qty;
                                                    const needsRepImei = Boolean(
                                                        r.isImeiTracked || r.ctx?.hasImei
                                                    );

                                                    return (
                                                        <div
                                                            key={`rep-${r.idx}`}
                                                            className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                                                        >
                                                            <div className="flex items-center justify-between text-xs">
                                                                <span className="font-bold text-slate-800">
                                                                    {r.item?.name}{" "}
                                                                    {r.item?.variantTitle
                                                                        ? `(${r.item.variantTitle})`
                                                                        : ""}
                                                                </span>
                                                                <span
                                                                    className={`font-semibold ${
                                                                        enoughStock
                                                                            ? "text-emerald-700"
                                                                            : "text-rose-600"
                                                                    }`}
                                                                >
                                                                    Healthy Stock:{" "}
                                                                    {r.availableReplacementStock} (Need{" "}
                                                                    {sel.qty})
                                                                </span>
                                                            </div>

                                                            {needsRepImei && enoughStock && (
                                                                <div className="space-y-2 pt-1 border-t border-slate-100">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className="text-[11px] font-semibold text-slate-600">
                                                                            Pick Replacement IMEI (
                                                                            {(sel.replacementImeis || []).length}/
                                                                            {sel.qty}):
                                                                        </span>
                                                                        <div className="flex items-center gap-1.5">
                                                                            <input
                                                                                type="text"
                                                                                value={replacementScanInput}
                                                                                onChange={(e) =>
                                                                                    setReplacementScanInput(
                                                                                        e.target.value
                                                                                    )
                                                                                }
                                                                                onKeyDown={(e) => {
                                                                                    if (e.key === "Enter") {
                                                                                        e.preventDefault();
                                                                                        handleReplacementImeiScan(
                                                                                            e.currentTarget
                                                                                                .value
                                                                                        );
                                                                                    }
                                                                                }}
                                                                                placeholder="Scan replacement IMEI..."
                                                                                className="input input-xs h-7 bg-slate-50 border-slate-300 rounded-lg font-mono text-[11px]"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                                                        {r.availableReplacementImeis.map(
                                                                            (repIm) => {
                                                                                const picked = (
                                                                                    sel.replacementImeis ||
                                                                                    []
                                                                                ).some(
                                                                                    (x) =>
                                                                                        x.imei1.toLowerCase() ===
                                                                                        repIm.imei1.toLowerCase()
                                                                                );
                                                                                return (
                                                                                    <button
                                                                                        key={repIm.imei1}
                                                                                        type="button"
                                                                                        onClick={() =>
                                                                                            toggleReplacementImei(
                                                                                                r.idx,
                                                                                                repIm,
                                                                                                sel.qty
                                                                                            )
                                                                                        }
                                                                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold cursor-pointer ${
                                                                                            picked
                                                                                                ? "bg-teal-600 text-white border-teal-600"
                                                                                                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400"
                                                                                        }`}
                                                                                    >
                                                                                        <Smartphone size={11} />
                                                                                        <span>{repIm.imei1}</span>
                                                                                    </button>
                                                                                );
                                                                            }
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* ── STEP 3: Two Full-Width Damage Disposition Checkboxes ── */}
                        <div className="space-y-2.5">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block">
                                3. Returned Product Condition &amp; Supplier Routing
                            </span>

                            {/* 1st Long Width Div: Mark as damage — Product WILL return to the supplier */}
                            <label
                                className={`flex items-start gap-3 w-full p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                                    isBox1Checked
                                        ? "bg-amber-50 border-amber-400 ring-1 ring-amber-400 dark:bg-amber-950/30 dark:border-amber-600"
                                        : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-amber-50/40"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    disabled={submitting}
                                    checked={isBox1Checked}
                                    onChange={(e) =>
                                        setDisposition(
                                            e.target.checked ? "pending_supplier_return" : "restocked"
                                        )
                                    }
                                    className="checkbox checkbox-sm checkbox-warning mt-0.5 rounded"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <Truck size={15} className="text-amber-600 shrink-0" />
                                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                                            Mark as damage
                                        </span>
                                    </div>
                                    <p className="text-xs text-amber-800 dark:text-amber-300 font-medium mt-0.5">
                                        Product will return to the supplier
                                    </p>
                                </div>
                            </label>

                            {/* Auto-detected origin supplier(s) shown read-only when Box 1 is checked */}
                            {isBox1Checked && selectedItemRows.length > 0 && (
                                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1.5 text-xs">
                                    <div className="flex items-center gap-1.5 text-amber-900 font-semibold">
                                        <Building2 size={14} className="text-amber-700 shrink-0" />
                                        <span>Auto-assigned Supplier (from original purchase):</span>
                                    </div>
                                    <div className="space-y-1 pl-5">
                                        {selectedItemRows.map((row) => (
                                            <div
                                                key={`sup-info-${row.idx}`}
                                                className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-950"
                                            >
                                                <span className="truncate font-medium">
                                                    {row.item?.name || "Item"}
                                                    {row.item?.variantTitle ? ` (${row.item.variantTitle})` : ""}
                                                </span>
                                                <span className="font-semibold shrink-0">
                                                    {row.ctx?.supplierName || "Default Supplier"}
                                                    {row.ctx?.unitPurchasePrice > 0
                                                        ? ` • Buy Cost: ${fmt(row.ctx.unitPurchasePrice)}`
                                                        : ""}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 2nd Long Width Div: Mark as damage — Product will NOT return to the supplier */}
                            <label
                                className={`flex items-start gap-3 w-full p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                                    isBox2Checked
                                        ? "bg-rose-50 border-rose-400 ring-1 ring-rose-400 dark:bg-rose-950/30 dark:border-rose-600"
                                        : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-rose-50/40"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    disabled={submitting}
                                    checked={isBox2Checked}
                                    onChange={(e) =>
                                        setDisposition(
                                            e.target.checked ? "damaged_loss" : "restocked"
                                        )
                                    }
                                    className="checkbox checkbox-sm checkbox-error mt-0.5 rounded"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <ShieldAlert size={15} className="text-rose-600 shrink-0" />
                                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                                            Mark as damage
                                        </span>
                                    </div>
                                    <p className="text-xs text-rose-700 dark:text-rose-300 font-medium mt-0.5">
                                        Product will not return to the supplier
                                    </p>
                                </div>
                            </label>

                            {/* Default Status Notice when neither damage box is selected */}
                            {disposition === "restocked" && (
                                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                                    <PackageCheck size={15} className="text-emerald-600 shrink-0" />
                                    <span>
                                        Neither damage option selected — product will return directly to live sellable stock.
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* ── STEP 4: Return Reason Textarea ── */}
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label
                                    htmlFor="return-reason-textarea"
                                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                                >
                                    4. Return Reason
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                    {REASON_PRESETS.map((preset) => {
                                        const active = reason === preset;
                                        return (
                                            <button
                                                key={preset}
                                                type="button"
                                                disabled={submitting}
                                                onClick={() => setReason(active ? "" : preset)}
                                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                                                    active
                                                        ? "bg-amber-100 text-amber-900 border-amber-300"
                                                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                                }`}
                                            >
                                                {preset}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <textarea
                                id="return-reason-textarea"
                                rows={3}
                                disabled={submitting}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Type the reason for return or replacement..."
                                className="textarea w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        {errorMsg && (
                            <p
                                role="alert"
                                className="flex items-center gap-1.5 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
                            >
                                <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
                                <span>{errorMsg}</span>
                            </p>
                        )}
                    </div>

                    {/* ── Sticky Footer ── */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 shrink-0">
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {customerAction === "replace" ? "Replacing" : "Returning"}{" "}
                            <strong className="text-slate-800 dark:text-slate-100">
                                {selectedUnits}
                            </strong>{" "}
                            {selectedUnits === 1 ? "unit" : "units"}
                        </span>

                        <div className="flex items-center gap-2.5 ml-auto">
                            <button
                                type="button"
                                onClick={() => onClose?.()}
                                disabled={submitting}
                                className="btn btn-sm h-9 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                aria-busy={submitting}
                                disabled={submitting || selectedUnits <= 0}
                                className="btn btn-sm h-9 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white border-none font-semibold gap-1.5 cursor-pointer tabular-nums"
                            >
                                {submitting ? (
                                    <>
                                        <span className="loading loading-spinner loading-xs" />
                                        <span>Processing...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 size={15} />
                                        <span>
                                            {customerAction === "replace"
                                                ? "Confirm Replacement"
                                                : `Confirm Return (${fmt(cashRefund)} Cash)`}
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
