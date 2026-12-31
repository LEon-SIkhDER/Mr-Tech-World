"use client";
import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import toast from "react-hot-toast";
import { ArrowLeft, Check, ChevronDown, Plus, RefreshCw, RotateCcw, Save, Scan, Search, ShieldAlert, Trash2, X } from "lucide-react";
import AddSupplier from "@/app/(dashboard)/supplier/AddSupplier";

const PAYMENT_METHODS = ["Cash", "Bank Transfer", "bKash", "Nagad", "Rocket", "Cheque"];

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const normalizeDateInput = (val) => {
    if (!val) return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
    }
    try {
        const dt = new Date(val);
        if (Number.isNaN(dt.getTime())) return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
        return dt.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
    } catch {
        return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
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

const getAttributeValues = (attr) => {
    if (Array.isArray(attr?.values)) return attr.values.filter(Boolean);
    if (Array.isArray(attr?.value)) return attr.value.filter(Boolean);
    return [];
};

const buildCartesianCombinations = (attrs, isSimple) => {
    const validAttrs = (attrs || []).filter((attr) => getAttributeValues(attr).length > 0);
    if (isSimple || validAttrs.length === 0) return [["Standard"]];
    const valueArrays = validAttrs.map((attr) => getAttributeValues(attr));
    let combo = [[]];
    for (const arr of valueArrays) {
        combo = combo.flatMap((prev) => arr.map((val) => [...prev, val]));
    }
    return combo;
};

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
    const oldSupName = String(purchase?.supplierName || purchase?.supplier?.name || "").trim().toLowerCase();
    const oldPrice = Number(oldVar?.purchasePrice) || 0;
    const oldQty = Number(oldVar?.quantity) || 0;
    const oldImeiSet = new Set(normalizeImeiList(oldVar?.imeis).map((x) => x.imei1.toLowerCase()));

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
        return invMatch && supMatch && Number(b.purchasePrice) === oldPrice && Number(b.receivedQuantity) === oldQty;
    });
    if (exact) return exact;

    if (oldInvoice) {
        const byInv = batches.find((b) => String(b.invoiceNo || "").trim().toLowerCase() === oldInvoice);
        if (byInv) return byInv;
    }

    return (
        batches.find((b) => {
            const bSupId = b.supplierId ? String(b.supplierId) : "";
            const bSupName = String(b.supplierName || "").trim().toLowerCase();
            const supMatch = (oldSupId && bSupId === oldSupId) || (oldSupName && bSupName === oldSupName);
            return supMatch && Number(b.purchasePrice) === oldPrice && Number(b.receivedQuantity) === oldQty;
        }) || null
    );
};

const buildEditDefaults = (purchase) => {
    const productInfo = purchase?.productInfo || null;
    const isSimple =
        purchase?.productType === "simple" ||
        productInfo?.productType === "simple" ||
        (!Array.isArray(purchase?.variantAttributes) || purchase.variantAttributes.length === 0) &&
        (!Array.isArray(productInfo?.variantAttributes) || productInfo.variantAttributes.length === 0);

    const attrs =
        Array.isArray(productInfo?.variantAttributes) && productInfo.variantAttributes.length > 0
            ? productInfo.variantAttributes
            : Array.isArray(purchase?.variantAttributes)
                ? purchase.variantAttributes
                : [];

    const rawVariants = Array.isArray(purchase?.variants) ? purchase.variants : [];
    const prodVariants = Array.isArray(productInfo?.variants) ? productInfo.variants : [];

    const variantRows = rawVariants.map((v, idx) => {
        const prodVar = findProductVariantForPurchase(prodVariants, v, isSimple);
        const batch = prodVar ? findMatchingBatchInVariant(prodVar.batches, purchase, v) : null;
        const soldQty = batch
            ? Math.max(0, (Number(batch.receivedQuantity) || 0) - (Number(batch.remainingQuantity) || 0))
            : 0;
        const normalizedImeis = normalizeImeiList(v.imeis);
        const activeBatchImeiSet = batch
            ? new Set(normalizeImeiList(batch.imeis).map((x) => x.imei1.toLowerCase()))
            : null;
        const soldImeiKeys =
            soldQty > 0 && activeBatchImeiSet
                ? normalizedImeis
                    .filter((x) => !activeBatchImeiSet.has(x.imei1.toLowerCase()))
                    .map((x) => x.imei1.toLowerCase())
                : [];

        const combo =
            Array.isArray(v.combination) && v.combination.length > 0
                ? v.combination
                : isSimple
                    ? ["Standard"]
                    : String(v.title || "Standard")
                        .split("/")
                        .map((s) => s.trim())
                        .filter(Boolean);

        return {
            rowKey: v.variantId || combo.join(",") || `row-${idx}`,
            variantId: v.variantId || "",
            batchId: batch?.batchId || v.batchId || "",
            combination: combo.length > 0 ? combo : ["Standard"],
            title: v.title || (isSimple ? "Standard" : combo.join(" / ")),
            attributes: Array.isArray(v.attributes) ? v.attributes : [],
            barcode: String(v.barcode || ""),
            purchasePrice: v.purchasePrice !== undefined && v.purchasePrice !== null ? String(v.purchasePrice) : "0",
            retailPrice: v.retailPrice !== undefined && v.retailPrice !== null ? String(v.retailPrice) : "0",
            mrp: v.mrp !== undefined && v.mrp !== null ? String(v.mrp) : "0",
            quantity: v.quantity !== undefined && v.quantity !== null ? String(v.quantity) : String(normalizedImeis.length),
            imeis: normalizedImeis,
            returnedQuantity: Number(v.returnedQuantity) || 0,
            returnedImeis: Array.isArray(v.returnedImeis) ? v.returnedImeis : [],
            soldQty,
            soldImeiKeys
        };
    });

    const hasAnySoldUnits = variantRows.some((r) => r.soldQty > 0);
    const rawPayments = Array.isArray(purchase?.payments) ? purchase.payments : [];
    const paymentsList = rawPayments.map((p, idx) => ({
        paymentId: p?.paymentId || `pay-${idx}`,
        method: PAYMENT_METHODS.includes(p?.method) ? p.method : "Cash",
        amount: p?.amount !== undefined && p?.amount !== null ? String(Number(p.amount) || 0) : "0",
        date: p?.date || purchase?.purchaseDate || purchase?.createdAt || new Date().toISOString(),
        note: p?.note || ""
    }));

    return {
        selectedProduct: purchase?.productId
            ? { _id: String(purchase.productId), name: purchase.productName || productInfo?.name || "Product" }
            : null,
        selectedSupplierId: String(purchase?.supplierId || purchase?.supplier?.supplierId || ""),
        fallbackSupplierName: purchase?.supplierName || purchase?.supplier?.name || "",
        invoiceNo: purchase?.invoiceNo || "",
        purchaseDate: normalizeDateInput(purchase?.purchaseDate || purchase?.createdAt),
        condition: purchase?.condition || "new",
        warranty: purchase?.warranty !== undefined && purchase?.warranty !== null ? String(purchase.warranty) : "0",
        shippingCost: purchase?.shippingCost !== undefined && purchase?.shippingCost !== null ? String(purchase.shippingCost) : "0",
        extraCost: purchase?.extraCost !== undefined && purchase?.extraCost !== null ? String(purchase.extraCost) : "0",
        includeShippingInTotal: Boolean(purchase?.includeShippingInTotal),
        includeExtraInTotal: Boolean(purchase?.includeExtraInTotal),
        notes: purchase?.notes || "",
        hasIMEI: Boolean(purchase?.hasImei),
        isSimpleProduct: isSimple,
        variantAttributes: attrs,
        variantRows,
        hasAnySoldUnits,
        paymentsList,
        paymentMethod: PAYMENT_METHODS.includes(purchase?.paymentMethod) ? purchase.paymentMethod : "Cash",
        paymentNote: purchase?.paymentNote || paymentsList[0]?.note || "",
        singlePaidInput:
            paymentsList.length === 1
                ? paymentsList[0].amount
                : purchase?.paidAmount !== undefined && purchase?.paidAmount !== null
                    ? String(Number(purchase.paidAmount) || 0)
                    : "0"
    };
};

const EditPurchaseForm = ({ initialPurchase }) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const defaults = buildEditDefaults(initialPurchase);

    const [submitting, setSubmitting] = useState(false);

    // Section 1 state
    const [selectedProduct, setSelectedProduct] = useState(() => defaults.selectedProduct);
    const [searchQuery, setSearchQuery] = useState("");
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);

    const [selectedSupplierId, setSelectedSupplierId] = useState(() => defaults.selectedSupplierId);
    const [invoiceNo, setInvoiceNo] = useState(() => defaults.invoiceNo);
    const [purchaseDate, setPurchaseDate] = useState(() => defaults.purchaseDate);
    const [condition, setCondition] = useState(() => defaults.condition);
    const [warranty, setWarranty] = useState(() => defaults.warranty);
    const [shippingCost, setShippingCost] = useState(() => defaults.shippingCost);
    const [extraCost, setExtraCost] = useState(() => defaults.extraCost);
    const [notes, setNotes] = useState(() => defaults.notes);

    // Section 2 state
    const [hasIMEI, setHasIMEI] = useState(() => defaults.hasIMEI);
    const [isSimpleProduct, setIsSimpleProduct] = useState(() => defaults.isSimpleProduct);
    const [variantAttributes, setVariantAttributes] = useState(() => defaults.variantAttributes);
    const [variantRows, setVariantRows] = useState(() => defaults.variantRows);
    const [loadingVariants, setLoadingVariants] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState(() => new Set());
    const [bulkPrices, setBulkPrices] = useState({ purchasePrice: "", retailPrice: "", mrp: "" });
    const selectAllRef = useRef(null);

    // IMEI modal state
    const modalRef = useRef(null);
    const imei1InputRef = useRef(null);
    const imei2InputRef = useRef(null);
    const [activeRowKey, setActiveRowKey] = useState("");
    const [imei1Input, setImei1Input] = useState("");
    const [imei2Input, setImei2Input] = useState("");

    // Section 3 state
    const [includeShippingInTotal, setIncludeShippingInTotal] = useState(() => defaults.includeShippingInTotal);
    const [includeExtraInTotal, setIncludeExtraInTotal] = useState(() => defaults.includeExtraInTotal);
    const [paymentsList, setPaymentsList] = useState(() => defaults.paymentsList);
    const [paymentMethod, setPaymentMethod] = useState(() => defaults.paymentMethod);
    const [paymentNote, setPaymentNote] = useState(() => defaults.paymentNote);
    const [singlePaidInput, setSinglePaidInput] = useState(() => defaults.singlePaidInput);
    const nextPaymentKeyRef = useRef(0);

    const { data: productsName = [] } = useQuery({
        queryKey: ["productsName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/products-name-id");
            return Array.isArray(data) ? data : [];
        }
    });

    const { data: suppliersName = [], refetch: refetchSuppliers } = useQuery({
        queryKey: ["suppliersName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        }
    });

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filteredProducts = productsName.filter((prod) =>
        prod?.name?.toLowerCase().includes(searchQuery.toLowerCase().trim())
    );

    const hasAnySoldUnits = defaults.hasAnySoldUnits;
    const isMultiPaymentMode = paymentsList.length > 1;

    // Live totals
    const subtotal = roundMoney(
        variantRows.reduce((sum, row) => {
            const price = Number(row.purchasePrice) || 0;
            const qty = hasIMEI ? row.imeis.length : (Number(row.quantity) || 0);
            return sum + price * qty;
        }, 0)
    );
    const effectiveShippingInTotal = includeShippingInTotal ? roundMoney(Math.max(0, Number(shippingCost) || 0)) : 0;
    const effectiveExtraInTotal = includeExtraInTotal ? roundMoney(Math.max(0, Number(extraCost) || 0)) : 0;
    const grandTotal = roundMoney(subtotal + effectiveShippingInTotal + effectiveExtraInTotal);
    const totalEnteredUnits = variantRows.reduce((sum, row) => {
        const qty = hasIMEI ? row.imeis.length : (Number(row.quantity) || 0);
        return sum + qty;
    }, 0);
    const totalExtraFeesForProfit = Math.round(Math.max(0, (Number(shippingCost) || 0) + (Number(extraCost) || 0)));

    const currentPaid = isMultiPaymentMode
        ? roundMoney(paymentsList.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0))
        : roundMoney(Math.max(0, Number(singlePaidInput) || 0));
    const existingRefund = roundMoney(Number(initialPurchase?.refundAmount) || 0);
    const existingCashRefunded = roundMoney(Number(initialPurchase?.cashRefunded) || 0);
    const effectiveNetCost = roundMoney(Math.max(0, grandTotal - existingRefund));
    const effectiveNetPaid = roundMoney(Math.max(0, currentPaid - existingCashRefunded));
    const dueAmount = roundMoney(Math.max(0, effectiveNetCost - effectiveNetPaid));
    const paymentStatus = dueAmount <= 0 ? "paid" : (currentPaid > 0 ? "partial" : "due");

    // Select a different catalog product (only allowed when no units are sold)
    const handleSelectProduct = async (prod) => {
        if (hasAnySoldUnits) return;
        setSelectedProduct(prod);
        setSearchQuery("");
        setIsDropdownOpen(false);
        setSelectedRowKeys(new Set());
        setBulkPrices({ purchasePrice: "", retailPrice: "", mrp: "" });
        if (!prod?._id) return;

        setLoadingVariants(true);
        try {
            const { data } = await axiosInstance.get(`/product/variants/${prod._id}`);
            const attrs = Array.isArray(data?.variantAttributes) ? data.variantAttributes : [];
            const isSimple =
                data?.productType === "simple" ||
                (attrs.length === 0 && (!data?.variantTypes || data.variantTypes.length === 0));
            setIsSimpleProduct(isSimple);
            setVariantAttributes(attrs);
            if (data?.hasImei !== undefined) {
                setHasIMEI(Boolean(data.hasImei));
            }
            const combos = buildCartesianCombinations(attrs, isSimple);
            const activeAttrs = isSimple ? [] : attrs.filter((a) => getAttributeValues(a).length > 0);
            setVariantRows(
                combos.map((combo, idx) => ({
                    rowKey: `${combo.join(",")}-${idx}`,
                    variantId: "",
                    batchId: "",
                    combination: isSimple ? [] : combo,
                    title: isSimple ? "Standard" : combo.join(" / "),
                    attributes: isSimple
                        ? []
                        : combo.map((val, i) => ({ name: activeAttrs[i]?.name || `Option ${i + 1}`, value: val })),
                    barcode: "",
                    purchasePrice: "",
                    retailPrice: "",
                    mrp: "",
                    quantity: "1",
                    imeis: [],
                    returnedQuantity: 0,
                    returnedImeis: [],
                    soldQty: 0,
                    soldImeiKeys: []
                }))
            );
        } catch (err) {
            console.error("Error fetching product variants:", err);
            toast.error("Failed to fetch product variants");
        } finally {
            setLoadingVariants(false);
        }
    };

    const handleAddMissingVariants = async () => {
        if (!selectedProduct?._id) {
            toast.error("Please select a target catalog product first!");
            return;
        }
        setLoadingVariants(true);
        try {
            const { data } = await axiosInstance.get(`/product/variants/${selectedProduct._id}`);
            const attrs = Array.isArray(data?.variantAttributes) ? data.variantAttributes : variantAttributes;
            const isSimple =
                data?.productType === "simple" ||
                (attrs.length === 0 && (!data?.variantTypes || data.variantTypes.length === 0));
            setIsSimpleProduct(isSimple);
            setVariantAttributes(attrs);

            const combos = buildCartesianCombinations(attrs, isSimple);
            const activeAttrs = isSimple ? [] : attrs.filter((a) => getAttributeValues(a).length > 0);
            const existingKeys = new Set(
                variantRows.map((r) => (isSimple ? "Standard" : r.combination.join(",")).toLowerCase())
            );

            const additions = [];
            combos.forEach((combo, idx) => {
                const key = (isSimple ? "Standard" : combo.join(",")).toLowerCase();
                if (!existingKeys.has(key)) {
                    additions.push({
                        rowKey: `added-${key}-${idx}`,
                        variantId: "",
                        batchId: "",
                        combination: isSimple ? [] : combo,
                        title: isSimple ? "Standard" : combo.join(" / "),
                        attributes: isSimple
                            ? []
                            : combo.map((val, i) => ({ name: activeAttrs[i]?.name || `Option ${i + 1}`, value: val })),
                        barcode: "",
                        purchasePrice: "",
                        retailPrice: "",
                        mrp: "",
                        quantity: "1",
                        imeis: [],
                        returnedQuantity: 0,
                        returnedImeis: [],
                        soldQty: 0,
                        soldImeiKeys: []
                    });
                }
            });

            if (additions.length === 0) {
                toast("All catalog variant combinations are already in the table.");
            } else {
                setVariantRows((prev) => [...prev, ...additions]);
                toast.success(`Added ${additions.length} missing variant combination(s)`);
            }
        } catch {
            toast.error("Failed to fetch catalog variants");
        } finally {
            setLoadingVariants(false);
        }
    };

    const handleRowFieldChange = (rowKey, field, value) => {
        setVariantRows((prev) =>
            prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: value } : r))
        );
    };

    const handleRemoveVariantRow = (row) => {
        if (isSimpleProduct || row.soldQty > 0) return;
        if (variantRows.length <= 1) {
            toast.error("Purchase must have at least one variant row.");
            return;
        }
        setVariantRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));
        setSelectedRowKeys((prev) => {
            if (!prev.has(row.rowKey)) return prev;
            const next = new Set(prev);
            next.delete(row.rowKey);
            return next;
        });
    };

    // Row selection & bulk pricing helpers
    const allRowKeys = variantRows.map((r) => r.rowKey);
    const showBulkControls = !isSimpleProduct && variantRows.length > 1;
    const activeSelectedKeys = allRowKeys.filter((k) => selectedRowKeys.has(k));
    const selectedCount = activeSelectedKeys.length;
    const allSelected = showBulkControls && selectedCount === allRowKeys.length;
    const someSelected = showBulkControls && selectedCount > 0 && !allSelected;

    useEffect(() => {
        if (selectAllRef.current) {
            selectAllRef.current.indeterminate = someSelected;
        }
    }, [someSelected]);

    const toggleSelectAllRows = () => {
        setSelectedRowKeys(allSelected ? new Set() : new Set(allRowKeys));
    };

    const toggleRowSelection = (rowKey) => {
        setSelectedRowKeys((prev) => {
            const next = new Set(prev);
            if (next.has(rowKey)) next.delete(rowKey);
            else next.add(rowKey);
            return next;
        });
    };

    const clearRowSelection = () => setSelectedRowKeys(new Set());

    const handleApplyBulkPrice = (field) => {
        const raw = String(bulkPrices[field] ?? "").trim();
        if (activeSelectedKeys.length === 0 || raw === "") return;
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) return;

        const selectedSet = new Set(activeSelectedKeys);
        setVariantRows((prev) =>
            prev.map((r) => (selectedSet.has(r.rowKey) ? { ...r, [field]: raw } : r))
        );
        setBulkPrices((prev) => ({ ...prev, [field]: "" }));
    };

    // IMEI modal helpers
    const activeRow = variantRows.find((r) => r.rowKey === activeRowKey) || null;

    const openImeiModal = (rowKey) => {
        setActiveRowKey(rowKey);
        setImei1Input("");
        setImei2Input("");
        modalRef.current?.showModal();
        setTimeout(() => {
            imei1InputRef.current?.focus();
        }, 100);
    };

    const isImeiPresentAcrossRows = (candidate) => {
        const lower = String(candidate || "").trim().toLowerCase();
        if (!lower) return false;
        return variantRows.some((r) =>
            r.imeis.some(
                (im) =>
                    im.imei1.toLowerCase() === lower ||
                    (im.imei2 && im.imei2.toLowerCase() === lower)
            )
        );
    };

    const handleAddUnit = () => {
        if (!activeRow) return;
        const val1 = imei1Input.trim();
        const val2 = imei2Input.trim();

        if (!val1) {
            toast.error("Please enter or scan IMEI 1");
            imei1InputRef.current?.focus();
            return;
        }
        if (val2 && val1.toLowerCase() === val2.toLowerCase()) {
            toast.error("IMEI 1 and IMEI 2 cannot be identical!");
            imei2InputRef.current?.focus();
            return;
        }
        if (isImeiPresentAcrossRows(val1)) {
            toast.error(`IMEI 1 "${val1}" has already been added!`);
            imei1InputRef.current?.focus();
            return;
        }
        if (val2 && isImeiPresentAcrossRows(val2)) {
            toast.error(`IMEI 2 "${val2}" has already been added!`);
            imei2InputRef.current?.focus();
            return;
        }

        const newUnit = { imei1: val1, imei2: val2 || "" };
        setVariantRows((prev) =>
            prev.map((r) => (r.rowKey === activeRow.rowKey ? { ...r, imeis: [...r.imeis, newUnit] } : r))
        );
        setImei1Input("");
        setImei2Input("");
        setTimeout(() => {
            imei1InputRef.current?.focus();
        }, 50);
    };

    const handleRemoveImei = (imei1) => {
        if (!activeRow) return;
        const lower = String(imei1 || "").trim().toLowerCase();
        if (activeRow.soldImeiKeys.includes(lower)) {
            toast.error("Cannot remove an IMEI that has already been sold.");
            return;
        }
        setVariantRows((prev) =>
            prev.map((r) =>
                r.rowKey === activeRow.rowKey
                    ? { ...r, imeis: r.imeis.filter((im) => im.imei1.toLowerCase() !== lower) }
                    : r
            )
        );
    };

    const handleClearUnsoldImeis = () => {
        if (!activeRow) return;
        const soldSet = new Set(activeRow.soldImeiKeys);
        setVariantRows((prev) =>
            prev.map((r) =>
                r.rowKey === activeRow.rowKey
                    ? { ...r, imeis: r.imeis.filter((im) => soldSet.has(im.imei1.toLowerCase())) }
                    : r
            )
        );
    };

    // Payment list helpers
    const handleAddInstallmentRow = () => {
        nextPaymentKeyRef.current += 1;
        if (paymentsList.length <= 1) {
            const existingSingleAmt = roundMoney(Math.max(0, Number(singlePaidInput) || 0));
            const baseList =
                existingSingleAmt > 0
                    ? [
                        {
                            paymentId: paymentsList[0]?.paymentId || `pay-init-${nextPaymentKeyRef.current}`,
                            method: paymentMethod || "Cash",
                            amount: String(existingSingleAmt),
                            date: paymentsList[0]?.date || purchaseDate || new Date().toISOString(),
                            note: paymentNote || "Initial payment"
                        }
                    ]
                    : [];
            nextPaymentKeyRef.current += 1;
            setPaymentsList([
                ...baseList,
                {
                    paymentId: `pay-new-${nextPaymentKeyRef.current}`,
                    method: "Cash",
                    amount: dueAmount > 0 ? String(dueAmount) : "0",
                    date: new Date().toISOString(),
                    note: "Additional supplier payment"
                }
            ]);
            return;
        }

        setPaymentsList((prev) => [
            ...prev,
            {
                paymentId: `pay-new-${nextPaymentKeyRef.current}`,
                method: "Cash",
                amount: dueAmount > 0 ? String(dueAmount) : "0",
                date: new Date().toISOString(),
                note: "Additional supplier payment"
            }
        ]);
    };

    const handleUpdatePaymentRow = (idx, field, val) => {
        setPaymentsList((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: val } : p)));
    };

    const handleDeletePaymentRow = (idx) => {
        setPaymentsList((prev) => {
            const next = prev.filter((_, i) => i !== idx);
            if (next.length === 1) {
                setSinglePaidInput(next[0].amount);
                setPaymentMethod(next[0].method);
                setPaymentNote(next[0].note || "");
            } else if (next.length === 0) {
                setSinglePaidInput("0");
            }
            return next;
        });
    };

    const handleRevertAll = () => {
        const fresh = buildEditDefaults(initialPurchase);
        setSelectedProduct(fresh.selectedProduct);
        setSearchQuery("");
        setSelectedSupplierId(fresh.selectedSupplierId);
        setInvoiceNo(fresh.invoiceNo);
        setPurchaseDate(fresh.purchaseDate);
        setCondition(fresh.condition);
        setWarranty(fresh.warranty);
        setShippingCost(fresh.shippingCost);
        setExtraCost(fresh.extraCost);
        setNotes(fresh.notes);
        setHasIMEI(fresh.hasIMEI);
        setIsSimpleProduct(fresh.isSimpleProduct);
        setVariantAttributes(fresh.variantAttributes);
        setVariantRows(fresh.variantRows);
        setSelectedRowKeys(new Set());
        setBulkPrices({ purchasePrice: "", retailPrice: "", mrp: "" });
        setIncludeShippingInTotal(fresh.includeShippingInTotal);
        setIncludeExtraInTotal(fresh.includeExtraInTotal);
        setPaymentsList(fresh.paymentsList);
        setPaymentMethod(fresh.paymentMethod);
        setPaymentNote(fresh.paymentNote);
        setSinglePaidInput(fresh.singlePaidInput);
        toast.success("Reverted changes to saved purchase values");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!selectedProduct?._id) {
            toast.error("Please select a target catalog product!");
            return;
        }
        if (!selectedSupplierId) {
            toast.error("Please select a supplier!");
            return;
        }
        if (!condition) {
            toast.error("Please select product condition!");
            return;
        }
        if (variantRows.length === 0) {
            toast.error("Purchase must include at least one variant row.");
            return;
        }

        const seenImeis = new Set();
        const variantsPayload = [];

        for (let i = 0; i < variantRows.length; i++) {
            const row = variantRows[i];
            const rowNum = i + 1;
            const titleLabel = row.title || `Row ${rowNum}`;

            const barcode = String(row.barcode || "").trim();
            if (!barcode) {
                toast.error(`Barcode is required for ${titleLabel} (Row ${rowNum})!`);
                return;
            }
            const purchasePrice = Number(row.purchasePrice);
            if (row.purchasePrice === "" || Number.isNaN(purchasePrice) || purchasePrice < 0) {
                toast.error(`Valid Purchase Price is required for ${titleLabel} (Row ${rowNum})!`);
                return;
            }
            const retailPrice = Number(row.retailPrice);
            if (row.retailPrice === "" || Number.isNaN(retailPrice) || retailPrice < 0) {
                toast.error(`Valid Retail Price is required for ${titleLabel} (Row ${rowNum})!`);
                return;
            }
            const mrp = Number(row.mrp);
            if (row.mrp === "" || Number.isNaN(mrp) || mrp < 0) {
                toast.error(`Valid MRP is required for ${titleLabel} (Row ${rowNum})!`);
                return;
            }

            let qty = 0;
            if (hasIMEI) {
                if (row.imeis.length === 0) {
                    toast.error(`Please add at least one IMEI for ${titleLabel} (Row ${rowNum})!`);
                    return;
                }
                if (row.imeis.length < row.soldQty) {
                    toast.error(`"${titleLabel}" has ${row.soldQty} sold unit(s) — IMEI count cannot be less than ${row.soldQty}.`);
                    return;
                }
                for (const im of row.imeis) {
                    const k1 = im.imei1.toLowerCase();
                    if (seenImeis.has(k1)) {
                        toast.error(`Duplicate IMEI "${im.imei1}" found across variants!`);
                        return;
                    }
                    seenImeis.add(k1);
                }
                qty = row.imeis.length;
            } else {
                qty = Number(row.quantity);
                const minAllowed = Math.max(1, row.soldQty);
                if (row.quantity === "" || Number.isNaN(qty) || qty < minAllowed) {
                    toast.error(`Quantity for "${titleLabel}" must be at least ${minAllowed}.`);
                    return;
                }
            }

            variantsPayload.push({
                ...(row.variantId ? { variantId: row.variantId } : {}),
                ...(row.batchId ? { batchId: row.batchId } : {}),
                combination: isSimpleProduct ? [] : row.combination,
                title: isSimpleProduct ? "Standard" : (row.title || row.combination.join(" / ")),
                attributes: isSimpleProduct ? [] : row.attributes,
                barcode,
                purchasePrice,
                retailPrice,
                mrp,
                imeis: row.imeis,
                quantity: qty,
                returnedQuantity: row.returnedQuantity || 0,
                returnedImeis: row.returnedImeis || []
            });
        }

        if (currentPaid < 0) {
            toast.error("Paid amount cannot be negative!");
            return;
        }
        if (currentPaid > grandTotal) {
            toast.error(`Paid amount (৳${currentPaid.toLocaleString()}) cannot exceed Grand Total (৳${grandTotal.toLocaleString()})!`);
            return;
        }

        let finalPayments = [];
        if (isMultiPaymentMode) {
            for (let i = 0; i < paymentsList.length; i++) {
                const p = paymentsList[i];
                const amt = roundMoney(Number(p.amount));
                if (!Number.isFinite(amt) || amt <= 0) {
                    toast.error(`Payment entry #${i + 1} amount must be greater than ৳0 (or remove it).`);
                    return;
                }
                finalPayments.push({
                    ...(p.paymentId && !p.paymentId.startsWith("pay-new-") && !p.paymentId.startsWith("pay-init-")
                        ? { paymentId: p.paymentId }
                        : {}),
                    amount: amt,
                    method: p.method || "Cash",
                    date: p.date || new Date().toISOString(),
                    note: p.note || ""
                });
            }
        } else if (currentPaid > 0) {
            const firstExisting = paymentsList[0];
            finalPayments = [
                {
                    ...(firstExisting?.paymentId && !firstExisting.paymentId.startsWith("pay-")
                        ? { paymentId: firstExisting.paymentId }
                        : {}),
                    amount: currentPaid,
                    method: paymentMethod || "Cash",
                    date: firstExisting?.date || (purchaseDate ? new Date(purchaseDate).toISOString() : new Date().toISOString()),
                    note: paymentNote.trim() || "Initial payment upon purchase"
                }
            ];
        }

        const matchedSupplier = suppliersName.find((s) => String(s._id) === String(selectedSupplierId));
        const supplierName = matchedSupplier?.name || defaults.fallbackSupplierName || "Wholesale Vendor";

        const activeAttrs = isSimpleProduct ? [] : variantAttributes.filter((v) => getAttributeValues(v).length > 0);
        const payload = {
            productId: selectedProduct._id,
            productName: selectedProduct.name,
            supplierId: selectedSupplierId,
            supplierName,
            supplier: {
                supplierId: selectedSupplierId,
                type: "vendor",
                name: supplierName
            },
            invoiceNo: invoiceNo.trim(),
            purchaseDate,
            condition,
            warranty: Math.max(0, Number(warranty) || 0),
            shippingCost: roundMoney(Math.max(0, Number(shippingCost) || 0)),
            extraCost: roundMoney(Math.max(0, Number(extraCost) || 0)),
            includeShippingInTotal,
            includeExtraInTotal,
            notes: notes.trim(),
            hasImei: hasIMEI,
            productType: isSimpleProduct ? "simple" : "variable",
            variantTypes: isSimpleProduct ? [] : activeAttrs.map((v) => v.name),
            variantAttributes: isSimpleProduct ? [] : variantAttributes,
            variants: variantsPayload,
            subtotal,
            totalCost: grandTotal,
            paidAmount: currentPaid,
            dueAmount,
            paymentStatus,
            paymentMethod: isMultiPaymentMode ? (finalPayments[0]?.method || paymentMethod || "Cash") : (paymentMethod || "Cash"),
            paymentNote: paymentNote.trim(),
            payments: finalPayments
        };

        const toastId = toast.loading("Saving full purchase changes...");
        setSubmitting(true);
        try {
            const { data } = await axiosInstance.patch(`/purchases/${initialPurchase._id}`, payload);
            if (!data?.success) {
                throw new Error(data?.message || "Failed to update purchase");
            }
            toast.success("Purchase updated successfully!", { id: toastId });
            queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
            queryClient.invalidateQueries({ queryKey: ["purchase-details"] });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
            queryClient.invalidateQueries({ queryKey: ["sales-report"] });
            router.push("/purchase");
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to update purchase", {
                id: toastId
            });
        } finally {
            setSubmitting(false);
        }
    };

    const invoiceBadge = initialPurchase?.invoiceNo?.trim() || `PO-${String(initialPurchase?._id || "").slice(-6).toUpperCase()}`;

    return (
        <div className="min-h-screen bg-slate-50">
            <form onSubmit={handleSubmit} className="max-w-7xl mx-auto py-8 px-4 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <Link href="/purchase" className="btn btn-sm btn-ghost p-1.5 hover:bg-slate-100 text-slate-700 rounded-xl">
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold text-slate-900">Advanced Edit Purchase</h1>
                                <span className="badge badge-sm font-mono bg-blue-50 text-blue-700 border-blue-200 font-bold">
                                    {invoiceBadge}
                                </span>
                                <span className="badge badge-sm bg-slate-900 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 text-white font-semibold">
                                    Advanced Edit
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                Modify full purchase details, product, supplier, variant pricing, IMEIs, and payments.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                        <button
                            type="button"
                            onClick={handleRevertAll}
                            className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl gap-1.5 cursor-pointer"
                        >
                            <RotateCcw size={14} />
                            <span>Revert Changes</span>
                        </button>
                    </div>
                </div>

                {/* Sold Stock Guardrail Banner */}
                {hasAnySoldUnits && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-900">
                        <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                            <p className="font-bold">Protected Sold Inventory</p>
                            <p className="text-amber-800">
                                One or more units from this purchase have already been sold. Changing the target product, removing sold variants, reducing quantity below sold count, or deleting sold IMEIs is locked.
                            </p>
                        </div>
                    </div>
                )}

                {/* Section 1: Purchase Information */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex items-center gap-2.5">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">1</span>
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">Purchase Information</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Update catalog product, supplier terms, invoice, and extra fees.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {/* Target Product */}
                        <div ref={dropdownRef} className="md:col-span-2 flex flex-col gap-1.5 relative">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Target Product <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative flex items-center">
                                <input
                                    type="text"
                                    disabled={hasAnySoldUnits}
                                    placeholder="Search existing catalog products..."
                                    value={selectedProduct ? selectedProduct.name : searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        if (selectedProduct) setSelectedProduct(null);
                                        setIsDropdownOpen(true);
                                    }}
                                    onFocus={() => {
                                        if (!hasAnySoldUnits) setIsDropdownOpen(true);
                                    }}
                                    className="input w-full pl-9 pr-16 border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                                />
                                <Search size={16} className="absolute left-3 text-slate-400 pointer-events-none" />

                                <div className="absolute right-3 flex items-center gap-1.5">
                                    {loadingVariants && <span className="loading loading-spinner loading-xs text-blue-600" />}
                                    {!hasAnySoldUnits && selectedProduct && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedProduct(null);
                                                setSearchQuery("");
                                                setIsDropdownOpen(true);
                                            }}
                                            title="Change product"
                                            className="text-slate-400 hover:text-rose-500 p-0.5 transition-colors cursor-pointer"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                    {!hasAnySoldUnits && (
                                        <button
                                            type="button"
                                            onClick={() => setIsDropdownOpen((prev) => !prev)}
                                            title="Toggle dropdown"
                                            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                        >
                                            <ChevronDown size={16} className={`transition-transform duration-200 ${isDropdownOpen ? "rotate-180" : ""}`} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {isDropdownOpen && !hasAnySoldUnits && (
                                <ul className="absolute z-30 left-0 right-0 top-full mt-1.5 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-sm">
                                    {filteredProducts.length === 0 ? (
                                        <li className="px-4 py-3 text-xs text-slate-400 text-center">
                                            No product found matching &quot;{searchQuery}&quot;
                                        </li>
                                    ) : (
                                        filteredProducts.map((prod) => {
                                            const isSelected = selectedProduct?._id === prod._id;
                                            return (
                                                <li
                                                    key={prod._id}
                                                    onClick={() => handleSelectProduct(prod)}
                                                    className={`px-4 py-2.5 flex items-center justify-between cursor-pointer hover:bg-blue-50/60 transition-colors ${isSelected ? "bg-blue-50 text-blue-600 font-semibold" : "text-slate-800"}`}
                                                >
                                                    <span>{prod.name}</span>
                                                    {isSelected && <Check size={16} className="text-blue-600" />}
                                                </li>
                                            );
                                        })
                                    )}
                                </ul>
                            )}
                        </div>

                        {/* Supplier */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Supplier / Vendor <span className="text-rose-500">*</span>
                            </label>
                            <div className="flex gap-2 items-center">
                                <select
                                    required
                                    value={selectedSupplierId}
                                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                                    className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm"
                                >
                                    <option value="">Select Supplier</option>
                                    {selectedSupplierId &&
                                        !suppliersName.some((s) => String(s._id) === String(selectedSupplierId)) &&
                                        defaults.fallbackSupplierName && (
                                            <option value={selectedSupplierId}>{defaults.fallbackSupplierName}</option>
                                        )}
                                    {suppliersName.map((sup) => (
                                        <option key={sup._id} value={sup._id}>
                                            {sup.name}
                                        </option>
                                    ))}
                                </select>
                                <AddSupplier
                                    onSuccess={(newId) => setSelectedSupplierId(newId)}
                                    refetch={refetchSuppliers}
                                    className="btn btn-square shrink-0 border-slate-300 hover:bg-slate-100"
                                >
                                    <Plus size={18} />
                                </AddSupplier>
                            </div>
                        </div>

                        {/* Invoice # */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Purchase Invoice / Challan #
                            </label>
                            <input
                                type="text"
                                value={invoiceNo}
                                onChange={(e) => setInvoiceNo(e.target.value)}
                                placeholder="e.g. PO-2026-001"
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        {/* Purchase Date */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Purchase Date
                            </label>
                            <input
                                type="date"
                                value={purchaseDate}
                                onChange={(e) => setPurchaseDate(e.target.value)}
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm"
                            />
                        </div>

                        {/* Condition */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Condition <span className="text-rose-500">*</span>
                            </label>
                            <select
                                required
                                value={condition}
                                onChange={(e) => setCondition(e.target.value)}
                                className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm"
                            >
                                <option value="new">New</option>
                                <option value="refurbished">Refurbished</option>
                                <option value="used">Used</option>
                            </select>
                        </div>

                        {/* Warranty */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Warranty (Months)
                            </label>
                            <input
                                type="number"
                                min="0"
                                value={warranty}
                                onChange={(e) => setWarranty(e.target.value)}
                                placeholder="e.g. 12"
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        {/* Shipping Cost */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Shipping Cost
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={shippingCost}
                                onChange={(e) => setShippingCost(e.target.value)}
                                placeholder="0.00"
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        {/* Extra Cost */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Extra Cost
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={extraCost}
                                onChange={(e) => setExtraCost(e.target.value)}
                                placeholder="0.00"
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        {/* Notes */}
                        <div className="md:col-span-3 flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Notes / Remarks <span className="text-[10px] text-slate-400 font-normal lowercase">(optional)</span>
                            </label>
                            <input
                                type="text"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Any additional notes about this purchase..."
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Section 2: Variant Pricing & Inventory */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">2</span>
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Variant Pricing &amp; Inventory</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Edit purchase cost, retail price, MRP, stock quantity, barcode, and IMEIs.</p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {showBulkControls && selectedCount > 0 && (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700">
                                    <span>{selectedCount} selected</span>
                                    <button
                                        type="button"
                                        onClick={clearRowSelection}
                                        className="text-blue-600 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                </div>
                            )}
                            <label className="btn btn-sm border-slate-300 text-slate-700 bg-white hover:bg-slate-100 gap-2 cursor-pointer">
                                <input
                                    onChange={(e) => setHasIMEI(e.target.checked)}
                                    checked={hasIMEI}
                                    type="checkbox"
                                    className="checkbox checkbox-sm"
                                />
                                <span className="text-xs font-semibold tracking-wide">TRACK IMEI</span>
                            </label>
                            {!isSimpleProduct && (
                                <button
                                    onClick={handleAddMissingVariants}
                                    type="button"
                                    className="btn btn-sm bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200 group gap-1.5"
                                >
                                    <RefreshCw size={15} className="group-hover:rotate-180 duration-300" /> Add Missing Variants
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr className="text-xs text-slate-600 uppercase tracking-wide border-b border-slate-200 *:px-3 *:align-top">
                                    {showBulkControls && (
                                        <th className="w-10 text-center">
                                            <input
                                                ref={selectAllRef}
                                                type="checkbox"
                                                checked={allSelected}
                                                onChange={toggleSelectAllRows}
                                                aria-label="Select all variants"
                                                className="checkbox checkbox-xs checkbox-primary mt-0.5"
                                            />
                                        </th>
                                    )}
                                    <th>S/N</th>
                                    <th>Variant Combination</th>
                                    <th>Barcode <span className="text-rose-500">*</span></th>
                                    {[
                                        { field: "purchasePrice", label: "Purchase Price" },
                                        { field: "retailPrice", label: "Retail Price" },
                                        { field: "mrp", label: "MRP" },
                                    ].map(({ field, label }) => {
                                        const rawVal = bulkPrices[field];
                                        const isInvalid = rawVal === "" || Number.isNaN(Number(rawVal)) || Number(rawVal) < 0;
                                        return (
                                            <th key={field}>
                                                <div className="flex flex-col gap-1.5">
                                                    <span>{label} <span className="text-rose-500">*</span></span>
                                                    {showBulkControls && (
                                                        <div className="flex items-center gap-1 normal-case font-normal">
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                placeholder="Bulk"
                                                                value={rawVal}
                                                                onChange={(e) => setBulkPrices((prev) => ({ ...prev, [field]: e.target.value }))}
                                                                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                                                                aria-label={`Bulk ${label}`}
                                                                className="input input-xs input-bordered border-slate-300 bg-white w-20 text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => handleApplyBulkPrice(field)}
                                                                disabled={selectedCount === 0 || isInvalid}
                                                                title={selectedCount === 0 ? "Select at least one row first" : `Apply to ${selectedCount} selected row(s)`}
                                                                className="btn btn-xs px-2 bg-blue-600 hover:bg-blue-700 text-white border-none disabled:bg-slate-200 disabled:text-slate-400 font-semibold"
                                                            >
                                                                Apply
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </th>
                                        );
                                    })}
                                    <th>QTY <span className="text-rose-500">*</span></th>
                                    {hasIMEI && <th>IMEI <span className="text-rose-500">*</span></th>}
                                    <th className="text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingVariants ? (
                                    <tr>
                                        <td colSpan={(hasIMEI ? 9 : 8) + (showBulkControls ? 1 : 0)} className="text-center py-8 text-slate-500">
                                            <span className="loading loading-spinner loading-md text-blue-600" />
                                            <p className="text-xs text-slate-400 mt-2">Loading variants...</p>
                                        </td>
                                    </tr>
                                ) : variantRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={(hasIMEI ? 9 : 8) + (showBulkControls ? 1 : 0)} className="text-center py-6 text-xs text-slate-400">
                                            No variant rows present.
                                        </td>
                                    </tr>
                                ) : (
                                    variantRows.map((row, index) => {
                                        const isSelected = showBulkControls && selectedRowKeys.has(row.rowKey);
                                        return (
                                            <tr
                                                key={row.rowKey}
                                                className={`*:px-3 border-b transition-colors ${isSelected
                                                    ? "bg-blue-50/70 hover:bg-blue-50 border-blue-200"
                                                    : "hover:bg-slate-50 border-slate-100"
                                                    }`}
                                            >
                                                {showBulkControls && (
                                                    <td className="w-10 text-center p-0">
                                                        <label className="p-3">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => toggleRowSelection(row.rowKey)}
                                                                aria-label={`Select variant ${index + 1}`}
                                                                className="checkbox checkbox-xs checkbox-primary"
                                                            />
                                                        </label>
                                                    </td>
                                                )}
                                                <th className="text-slate-500 font-normal">{index + 1}</th>
                                                <td className="min-w-40">
                                                    {isSimpleProduct ? (
                                                        <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold">
                                                            Standard Item
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1.5 items-center">
                                                            {(row.combination.length > 0 ? row.combination : [row.title || "Variant"]).map((value, i) => (
                                                                <span key={i} className="badge badge-sm bg-slate-100 text-slate-700 border-slate-200 font-medium">
                                                                    {value}
                                                                </span>
                                                            ))}
                                                            {Math.max(0, row.soldQty - (Number(row.returnedQuantity) || 0)) > 0 && (
                                                                <span className="badge badge-xs bg-amber-50 text-amber-800 border-amber-200 font-semibold">
                                                                    {Math.max(0, row.soldQty - (Number(row.returnedQuantity) || 0))} sold
                                                                </span>
                                                            )}
                                                            {row.returnedQuantity > 0 && (
                                                                <span className="badge badge-xs bg-rose-50 text-rose-700 border-rose-200 font-semibold">
                                                                    {row.returnedQuantity} returned
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    <input
                                                        required
                                                        type="text"
                                                        value={row.barcode}
                                                        onChange={(e) => handleRowFieldChange(row.rowKey, "barcode", e.target.value)}
                                                        placeholder="Scan or enter barcode"
                                                        className="input input-sm input-bordered border-slate-300 w-44 text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        required
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={row.purchasePrice}
                                                        onChange={(e) => handleRowFieldChange(row.rowKey, "purchasePrice", e.target.value)}
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        required
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={row.retailPrice}
                                                        onChange={(e) => handleRowFieldChange(row.rowKey, "retailPrice", e.target.value)}
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        required
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={row.mrp}
                                                        onChange={(e) => handleRowFieldChange(row.rowKey, "mrp", e.target.value)}
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    {hasIMEI ? (
                                                        <input
                                                            value={row.imeis.length}
                                                            type="number"
                                                            min="0"
                                                            readOnly
                                                            className="input input-sm input-bordered w-20 bg-blue-50 font-bold text-blue-700 border-blue-200 cursor-not-allowed focus:outline-none"
                                                        />
                                                    ) : (
                                                        <div className="space-y-0.5">
                                                            <input
                                                                required
                                                                type="number"
                                                                min={Math.max(1, row.soldQty)}
                                                                value={row.quantity}
                                                                onChange={(e) => handleRowFieldChange(row.rowKey, "quantity", e.target.value)}
                                                                placeholder="0"
                                                                className="input input-sm input-bordered w-20 border-slate-300 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                            />
                                                            {row.soldQty > 0 && (
                                                                <span className="text-[10px] text-amber-700 block">Min: {row.soldQty}</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                {hasIMEI && (
                                                    <td>
                                                        <button
                                                            onClick={() => openImeiModal(row.rowKey)}
                                                            type="button"
                                                            className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none font-medium text-xs"
                                                        >
                                                            IMEIs ({row.imeis.length})
                                                        </button>
                                                    </td>
                                                )}
                                                <td className="text-center">
                                                    {isSimpleProduct || row.soldQty > 0 ? (
                                                        <span className="text-xs text-slate-400 font-medium" title={row.soldQty > 0 ? "Cannot remove variant with sold units" : ""}>
                                                            —
                                                        </span>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleRemoveVariantRow(row)}
                                                            type="button"
                                                            className="btn btn-ghost btn-xs btn-square text-rose-400 hover:bg-rose-50 hover:text-rose-600"
                                                        >
                                                            <X size={15} />
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Section 3: Payment & Settlement */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">3</span>
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Payment &amp; Settlement</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Manage supplier payments and track outstanding due.</p>
                            </div>
                        </div>

                        <div>
                            {paymentStatus === "paid" && (
                                <span className="badge badge-sm bg-emerald-50 text-emerald-700 border-emerald-200 font-bold px-3 py-1">
                                    FULL PAID
                                </span>
                            )}
                            {paymentStatus === "partial" && (
                                <span className="badge badge-sm bg-amber-50 text-amber-700 border-amber-200 font-bold px-3 py-1">
                                    PARTIAL DUE
                                </span>
                            )}
                            {paymentStatus === "due" && (
                                <span className="badge badge-sm bg-rose-50 text-rose-700 border-rose-200 font-bold px-3 py-1">
                                    100% DUE
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pt-1">
                        {/* Left Side */}
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center gap-4 p-2.5 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={includeShippingInTotal}
                                        onChange={(e) => setIncludeShippingInTotal(e.target.checked)}
                                        className="checkbox checkbox-xs rounded border-slate-300 checked:bg-blue-600 checked:border-blue-600 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">
                                        Include shipping cost
                                        {Number(shippingCost) > 0 && (
                                            <span className="text-slate-400 font-normal ml-1">(৳{Number(shippingCost).toLocaleString()})</span>
                                        )}
                                    </span>
                                </label>

                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={includeExtraInTotal}
                                        onChange={(e) => setIncludeExtraInTotal(e.target.checked)}
                                        className="checkbox checkbox-xs rounded border-slate-300 checked:bg-blue-600 checked:border-blue-600 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">
                                        Include extra cost
                                        {Number(extraCost) > 0 && (
                                            <span className="text-slate-400 font-normal ml-1">(৳{Number(extraCost).toLocaleString()})</span>
                                        )}
                                    </span>
                                </label>
                            </div>

                            {!isMultiPaymentMode ? (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                Payment Method <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                required
                                                value={paymentMethod}
                                                onChange={(e) => setPaymentMethod(e.target.value)}
                                                className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm font-medium"
                                            >
                                                {PAYMENT_METHODS.map((m) => (
                                                    <option key={m} value={m}>
                                                        {m}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="flex flex-col gap-1.5">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                    Paid Amount <span className="text-rose-500">*</span>
                                                </label>
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSinglePaidInput("0")}
                                                        className={`px-2 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${Number(singlePaidInput) === 0
                                                            ? "bg-rose-100 text-rose-700 border border-rose-200"
                                                            : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                                            }`}
                                                    >
                                                        0 (Due)
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSinglePaidInput(String(grandTotal))}
                                                        className={`px-2 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${Number(singlePaidInput) === grandTotal
                                                            ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                                                            : "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                                                            }`}
                                                    >
                                                        Full
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="relative flex items-center">
                                                <span className="absolute left-3.5 text-sm font-bold text-slate-400 select-none">৳</span>
                                                <input
                                                    required
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    placeholder="0.00"
                                                    value={singlePaidInput}
                                                    onChange={(e) => setSinglePaidInput(e.target.value)}
                                                    className="w-full input pl-8 border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm font-bold"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                Payment Reference / Note
                                            </label>
                                            <button
                                                type="button"
                                                onClick={handleAddInstallmentRow}
                                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <Plus size={12} /> Add Installment
                                            </button>
                                        </div>
                                        <input
                                            type="text"
                                            value={paymentNote}
                                            onChange={(e) => setPaymentNote(e.target.value)}
                                            placeholder="e.g. TrxID / Cheque # / Counter cash"
                                            className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm placeholder:text-slate-400"
                                        />
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                            Recorded Payments ({paymentsList.length})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleAddInstallmentRow}
                                            className="btn btn-xs bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg gap-1 cursor-pointer"
                                        >
                                            <Plus size={12} /> Add Payment
                                        </button>
                                    </div>
                                    <div className="space-y-2">
                                        {paymentsList.map((p, idx) => (
                                            <div key={p.paymentId || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                                <div className="sm:col-span-3">
                                                    <select
                                                        value={p.method}
                                                        onChange={(e) => handleUpdatePaymentRow(idx, "method", e.target.value)}
                                                        className="select select-xs h-8 w-full bg-white border-slate-300 rounded-lg text-xs"
                                                    >
                                                        {PAYMENT_METHODS.map((m) => (
                                                            <option key={m} value={m}>{m}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="sm:col-span-3">
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0.01"
                                                        value={p.amount}
                                                        onChange={(e) => handleUpdatePaymentRow(idx, "amount", e.target.value)}
                                                        className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-xs font-mono font-bold"
                                                    />
                                                </div>
                                                <div className="sm:col-span-5">
                                                    <input
                                                        type="text"
                                                        value={p.note}
                                                        onChange={(e) => handleUpdatePaymentRow(idx, "note", e.target.value)}
                                                        placeholder="Note..."
                                                        className="input input-xs h-8 w-full bg-white border-slate-300 rounded-lg text-xs"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1 flex justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeletePaymentRow(idx)}
                                                        className="btn btn-xs btn-ghost text-rose-500 hover:bg-rose-50 px-1.5 cursor-pointer"
                                                        title="Remove payment"
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Right Side: Summary */}
                        <div className="bg-slate-50/90 rounded-2xl border border-slate-200 p-5 space-y-3.5">
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 font-medium">Subtotal (Goods)</span>
                                <span className="font-semibold text-slate-800">৳{subtotal.toLocaleString()}</span>
                            </div>

                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 font-medium flex items-center gap-1.5">
                                    <span>Shipping &amp; Extra</span>
                                    {!includeShippingInTotal && !includeExtraInTotal && (Number(shippingCost) > 0 || Number(extraCost) > 0) && (
                                        <span className="text-[10px] text-slate-400 font-normal">(Excluded)</span>
                                    )}
                                </span>
                                <span className="font-semibold text-slate-800">
                                    ৳{(effectiveShippingInTotal + effectiveExtraInTotal).toLocaleString()}
                                </span>
                            </div>

                            {totalExtraFeesForProfit > 0 && (
                                <div className="text-[11px] text-teal-700 bg-teal-50/70 border border-teal-200/70 rounded-lg px-2.5 py-1.5">
                                    {totalEnteredUnits > 0
                                        ? `Profit calculation includes +৳${Math.round(totalExtraFeesForProfit / totalEnteredUnits).toLocaleString()}/unit extra cost (৳${totalExtraFeesForProfit.toLocaleString()} total across ${totalEnteredUnits} pcs).`
                                        : `Profit calculation will include ৳${totalExtraFeesForProfit.toLocaleString()} shipping & extra cost across purchased units.`}
                                </div>
                            )}

                            <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                                <div>
                                    <span className="text-sm font-bold text-slate-900 block">Grand Total</span>
                                    <span className="text-[11px] text-slate-400 block">Payable to supplier</span>
                                </div>
                                <span className="text-xl font-black">৳{grandTotal.toLocaleString()}</span>
                            </div>

                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 font-medium">Paid Amount</span>
                                <span className="font-bold text-emerald-600">৳{currentPaid.toLocaleString()}</span>
                            </div>

                            <div className="pt-2.5 border-t border-dashed border-slate-200 flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-700">Due Amount</span>
                                <span className={`text-lg font-black ${dueAmount > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                    ৳{dueAmount.toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2 pb-8">
                    <Link href="/purchase" className="btn btn-sm border-slate-300 text-slate-600 bg-white hover:bg-slate-100">
                        Cancel
                    </Link>
                    <button
                        disabled={submitting}
                        type="submit"
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm gap-2 px-6 cursor-pointer"
                    >
                        <Save size={16} /> {submitting ? "Saving..." : "Save Full Changes"}
                    </button>
                </div>
            </form>

            {/* IMEI Modal */}
            <dialog ref={modalRef} className="modal z-50">
                <div className="modal-box max-w-xl bg-white border border-slate-200 shadow-2xl rounded-2xl text-slate-900 p-6">
                    <form method="dialog">
                        <button className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 hover:bg-slate-100">✕</button>
                    </form>

                    <div className="flex items-center gap-2.5 mb-1">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <Scan size={18} />
                        </div>
                        <div>
                            <h3 className="font-bold text-base text-slate-900">Edit IMEI Serials</h3>
                            <p className="text-xs text-slate-500">
                                {activeRow ? `Variant: ${activeRow.title}` : "Manage hardware serials for this batch"}
                            </p>
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                            <div className="md:col-span-5 space-y-1">
                                <label className="block text-xs font-semibold text-slate-700">
                                    IMEI 1 <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        ref={imei1InputRef}
                                        type="text"
                                        value={imei1Input}
                                        onChange={(e) => setImei1Input(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                const val1 = imei1Input.trim();
                                                if (!val1) {
                                                    toast.error("Please enter or scan IMEI 1");
                                                    return;
                                                }
                                                if (isImeiPresentAcrossRows(val1)) {
                                                    toast.error(`IMEI 1 "${val1}" has already been added!`);
                                                    return;
                                                }
                                                imei2InputRef.current?.focus();
                                            }
                                        }}
                                        placeholder="Scan / Enter IMEI 1..."
                                        className="input input-sm h-10 input-bordered w-full pr-8 font-mono text-xs border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400"
                                    />
                                    <Scan size={15} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                </div>
                            </div>

                            <div className="md:col-span-5 space-y-1">
                                <label className="block text-xs font-semibold text-slate-700">
                                    IMEI 2 <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                                </label>
                                <div className="relative">
                                    <input
                                        ref={imei2InputRef}
                                        type="text"
                                        value={imei2Input}
                                        onChange={(e) => setImei2Input(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleAddUnit();
                                            }
                                        }}
                                        placeholder="Scan / Enter IMEI 2..."
                                        className="input input-sm h-10 input-bordered w-full pr-8 font-mono text-xs border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400"
                                    />
                                    <Scan size={15} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <button
                                    type="button"
                                    onClick={handleAddUnit}
                                    className="btn btn-sm h-10 w-full bg-blue-600 hover:bg-blue-700 text-white border-none font-semibold text-xs flex items-center justify-center gap-1 shadow-sm cursor-pointer"
                                >
                                    <Plus size={15} /> Add
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between mb-2 mt-5">
                        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                            Added Units ({activeRow?.imeis.length || 0})
                        </label>
                        {activeRow && activeRow.imeis.length > activeRow.soldImeiKeys.length && (
                            <button
                                type="button"
                                onClick={handleClearUnsoldImeis}
                                className="text-[11px] text-rose-500 hover:text-rose-700 font-medium cursor-pointer"
                            >
                                Clear Unsold
                            </button>
                        )}
                    </div>

                    <div className="w-full min-h-32 max-h-72 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                        {!activeRow || activeRow.imeis.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400">
                                <Scan size={26} className="mb-1 text-slate-300" />
                                <p className="text-xs font-medium text-slate-500">No units registered yet</p>
                            </div>
                        ) : (
                            activeRow.imeis.map((unit, idx) => {
                                const isSold = activeRow.soldImeiKeys.includes(unit.imei1.toLowerCase());
                                return (
                                    <div
                                        key={`${unit.imei1}-${idx}`}
                                        className="bg-white px-3 py-2 rounded-lg border border-slate-200 flex items-center justify-between text-xs font-mono text-slate-800 shadow-xs"
                                    >
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <span className="font-sans font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                #{idx + 1}
                                            </span>
                                            <div>
                                                <span className="text-[11px] font-sans font-semibold text-slate-500 mr-1.5">IMEI 1:</span>
                                                <span className="font-bold text-slate-900">{unit.imei1}</span>
                                            </div>
                                            {unit.imei2 ? (
                                                <div>
                                                    <span className="text-[11px] font-sans font-semibold text-slate-500 mr-1.5">IMEI 2:</span>
                                                    <span className="text-slate-700">{unit.imei2}</span>
                                                </div>
                                            ) : (
                                                <span className="text-[10px] font-sans text-slate-400 italic">(Single SIM)</span>
                                            )}
                                            {isSold && (
                                                <span className="badge badge-xs font-sans bg-amber-100 text-amber-800 border-amber-200 font-semibold">
                                                    Sold (Locked)
                                                </span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            disabled={isSold}
                                            onClick={() => handleRemoveImei(unit.imei1)}
                                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                            title={isSold ? "Sold IMEI cannot be removed" : "Remove Unit"}
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="modal-action mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">
                            Total Units: <strong className="text-slate-900">{activeRow?.imeis.length || 0}</strong>
                        </span>
                        <form method="dialog">
                            <button className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none px-5 rounded-lg text-xs font-semibold cursor-pointer">
                                Done
                            </button>
                        </form>
                    </div>
                </div>
                <form method="dialog" className="modal-backdrop">
                    <button>close</button>
                </form>
            </dialog>
        </div>
    );
};

export default EditPurchaseForm;
