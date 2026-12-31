'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { useSession } from '@/app/lib/auth-client';
import { AlertCircle, ArrowLeft, Check, ChevronDown, Lock, Plus, RefreshCw, RotateCcw, Save, Scan, Search, Smartphone, Barcode, Truck, Unlock, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import showSwal from '@/utils/showSwal';
import { getDhakaDateStr } from '@/utils/dhakaDate';
import AddSupplier from '../supplier/AddSupplier';
import SettleSupplierReturnModal from '@/Components/Modals/SettleSupplierReturnModal';

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const NewPurchaseContent = () => {
    // -------------------------------------------------------------
    // Live Pricing, Costs & Payment State
    // -------------------------------------------------------------
    const [shippingCost, setShippingCost] = useState(0);
    const [extraCost, setExtraCost] = useState(0);
    const [includeShippingInTotal, setIncludeShippingInTotal] = useState(false);
    const [includeExtraInTotal, setIncludeExtraInTotal] = useState(false);
    const [rowPrices, setRowPrices] = useState({});       // { [comboKey]: price }
    const [rowRetailPrices, setRowRetailPrices] = useState({}); // { [comboKey]: retailPrice }
    const [rowMrps, setRowMrps] = useState({});               // { [comboKey]: mrp }
    const [rowQuantities, setRowQuantities] = useState({}); // { [comboKey]: qty }
    const [selectedRowKeys, setSelectedRowKeys] = useState(() => new Set());
    const [bulkPrices, setBulkPrices] = useState({ purchasePrice: "", retailPrice: "", mrp: "" });
    const selectAllRef = useRef(null);
    const [paidAmount, setPaidAmount] = useState("");      // user-entered paid amount
    const [paymentMethod, setPaymentMethod] = useState("Cash");
    const [paymentNote, setPaymentNote] = useState("");

    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const searchParams = useSearchParams();
    const urlProductId = searchParams.get("productId");
    const urlSupplierId = searchParams.get("supplierId");
    const appliedUrlProductIdRef = useRef(null);
    const appliedUrlSupplierIdRef = useRef(null);
    const handleSelectProductRef = useRef(null);
    const [submitting, setSubmitting] = useState(false);

    // Fetch existing catalog products so the user can select which product this purchase is for
    const { data: productsName } = useQuery({
        queryKey: ["productsName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/products-name-id");
            return Array.isArray(data) ? data : [];
        }
    });

    // Fetch existing suppliers (name and id) for dropdown selection
    const { data: suppliersName, refetch: refetchSuppliers } = useQuery({
        queryKey: ["suppliersName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        }
    });

    const [selectedSupplierId, setSelectedSupplierId] = useState("");

    // Target Product Search & Select Combobox State
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [purchaseDate, setPurchaseDate] = useState(() => getDhakaDateStr());
    const dropdownRef = useRef(null);

    // Variant Attributes fetched from product catalog & generated combinations
    const [variantAttributes, setVariantAttributes] = useState([]);
    const [isSimpleProduct, setIsSimpleProduct] = useState(false);
    const [loadingVariants, setLoadingVariants] = useState(false);
    const [combinations, setCombinations] = useState([]);
    const removedCombination = useRef([]);

    // IMEI tracking state
    const modalRef = useRef();
    const imei1InputRef = useRef(null);
    const imei2InputRef = useRef(null);
    const [imei1Input, setImei1Input] = useState("");
    const [imei2Input, setImei2Input] = useState("");
    const [hasIMEI, setHasIMEI] = useState(false);
    const [activeComboModal, setActiveComboModal] = useState("");
    const [IMEIs, setIMEIs] = useState([]);
    const [settlePendingTarget, setSettlePendingTarget] = useState(null);
    const [takeBackOverrides, setTakeBackOverrides] = useState({});   // { [comboKey]: boolean }
    const [unlockedPriceRows, setUnlockedPriceRows] = useState({});   // { [comboKey]: boolean }
    const [unlockModalComboKey, setUnlockModalComboKey] = useState(null);

    // Fetch strictly `sent_to_supplier` items when BOTH Target Product & Supplier are selected (Step 3)
    const { data: pendingReturnData, refetch: refetchPendingReturns } = useQuery({
        queryKey: ["pending-returns-by-product", selectedProduct?._id || "", selectedSupplierId || "", "sent_to_supplier"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/returns/pending-by-product", {
                params: {
                    productId: selectedProduct._id,
                    supplierId: selectedSupplierId,
                    status: "sent_to_supplier",
                },
            });
            return data;
        },
        enabled: Boolean(selectedProduct?._id && selectedSupplierId),
    });

    // Map `sent_to_supplier` return info by variant combination key / title
    const pendingByComboMap = useMemo(() => {
        const map = new Map();
        for (const v of pendingReturnData?.variants || []) {
            if (v.comboKey) map.set(v.comboKey.toLowerCase(), v);
            if (v.variantTitle) map.set(v.variantTitle.toLowerCase(), v);
            if (isSimpleProduct) map.set("standard", v);
        }
        return map;
    }, [pendingReturnData, isSimpleProduct]);

    const findPendingInfo = (comboKey) => (
        pendingByComboMap.get(comboKey.toLowerCase()) ||
        pendingByComboMap.get(comboKey.split(",").join(" / ").toLowerCase()) ||
        null
    );

    const isRowTakingBack = (comboKey) => {
        const info = findPendingInfo(comboKey);
        return Boolean(info && info.pendingQty > 0 && takeBackOverrides[comboKey] !== false);
    };

    const isRowPriceLocked = (comboKey) => (
        isRowTakingBack(comboKey) && !unlockedPriceRows[comboKey]
    );

    const getEffectiveRowPrice = (comboKey) => {
        if (isRowPriceLocked(comboKey)) {
            const info = findPendingInfo(comboKey);
            return info && Number(info.prevPurchasePrice) > 0 ? String(info.prevPurchasePrice) : "0";
        }
        if (rowPrices[comboKey] !== undefined) return rowPrices[comboKey];
        const pendingInfo = findPendingInfo(comboKey);
        if (pendingInfo && Number(pendingInfo.prevPurchasePrice) > 0) {
            return String(pendingInfo.prevPurchasePrice);
        }
        return "";
    };

    const getEffectiveRetailPrice = (comboKey) => {
        if (rowRetailPrices[comboKey] !== undefined) return rowRetailPrices[comboKey];
        const pendingInfo = findPendingInfo(comboKey);
        if (pendingInfo && Number(pendingInfo.retailPrice) > 0) {
            return String(pendingInfo.retailPrice);
        }
        return "";
    };

    const getEffectiveMrp = (comboKey) => {
        if (rowMrps[comboKey] !== undefined) return rowMrps[comboKey];
        const pendingInfo = findPendingInfo(comboKey);
        if (pendingInfo && Number(pendingInfo.mrp) > 0) {
            return String(pendingInfo.mrp);
        }
        return "";
    };

    const getEffectiveRowQtyInput = (comboKey) => {
        if (rowQuantities[comboKey] !== undefined) return rowQuantities[comboKey];
        if (isRowTakingBack(comboKey)) {
            const info = findPendingInfo(comboKey);
            if (info && info.pendingQty > 0) return String(info.pendingQty);
        }
        return "";
    };

    const getNumericRowQty = (comboKey) => {
        if (hasIMEI) {
            return IMEIs.find((obj) => obj[comboKey])?.[comboKey]?.length || 0;
        }
        const raw = getEffectiveRowQtyInput(comboKey);
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    };

    // Compute exact FIFO already-paid replacement credit, sending extra cost, and price diff for a variant row
    const computeRowMetrics = (comboKey) => {
        const info = findPendingInfo(comboKey);
        const hasSentReturn = Boolean(info && info.pendingQty > 0);
        const takingBack = hasSentReturn && takeBackOverrides[comboKey] !== false;
        const locked = takingBack && !unlockedPriceRows[comboKey];
        const qty = getNumericRowQty(comboKey);
        const sentQty = hasSentReturn ? Number(info.pendingQty) || 0 : 0;
        const repQty = takingBack ? Math.min(qty, sentQty) : 0;
        const newBuyQty = Math.max(0, qty - repQty);

        let alreadyPaidForRep = 0;
        let sendingExtraForRep = 0;
        if (repQty > 0 && Array.isArray(info?.records)) {
            let need = repQty;
            for (const rec of info.records) {
                if (need <= 0) break;
                const recPending = Math.max(1, Number(rec.pendingQuantity ?? rec.quantity) || 1);
                const take = Math.min(need, recPending);
                const uPrice = Number(rec.unitPurchasePrice || rec.unitCostPrice) || 0;
                const remSend = Math.round(Math.max(0, Number(rec.remainingSendingCost ?? rec.sendingCost) || 0));
                const shareSend = take >= recPending ? remSend : Math.round((remSend * take) / recPending);
                alreadyPaidForRep = round2(alreadyPaidForRep + take * uPrice);
                sendingExtraForRep += shareSend;
                need -= take;
            }
        }

        const prevUnitPrice = repQty > 0
            ? round2(alreadyPaidForRep / repQty)
            : (Number(info?.prevPurchasePrice) || 0);
        const effectiveUnitPrice = locked
            ? prevUnitPrice
            : (Number(getEffectiveRowPrice(comboKey)) || 0);

        const grossRowCost = round2(qty * effectiveUnitPrice);
        const priceDiffPerUnit = locked ? 0 : round2(effectiveUnitPrice - prevUnitPrice);
        const priceDiffTotal = locked ? 0 : round2(repQty * effectiveUnitPrice - alreadyPaidForRep);
        const rowPayable = round2(grossRowCost - alreadyPaidForRep);

        return {
            info,
            hasSentReturn,
            takingBack,
            locked,
            qty,
            sentQty,
            repQty,
            newBuyQty,
            prevUnitPrice,
            effectiveUnitPrice,
            alreadyPaidForRep,
            sendingExtraForRep,
            grossRowCost,
            priceDiffPerUnit,
            priceDiffTotal,
            rowPayable,
        };
    };

    // Row selection & bulk pricing derived state
    const allComboKeys = combinations.map((c) => c.join(","));
    const showBulkControls = !isSimpleProduct && combinations.length > 1;
    const activeSelectedKeys = allComboKeys.filter((k) => selectedRowKeys.has(k));
    const selectedCount = activeSelectedKeys.length;
    const allSelected = showBulkControls && selectedCount === allComboKeys.length;
    const someSelected = showBulkControls && selectedCount > 0 && !allSelected;

    useEffect(() => {
        if (selectAllRef.current) {
            selectAllRef.current.indeterminate = someSelected;
        }
    }, [someSelected]);

    const toggleSelectAllRows = () => {
        setSelectedRowKeys(allSelected ? new Set() : new Set(allComboKeys));
    };

    const toggleRowSelection = (comboKey) => {
        setSelectedRowKeys((prev) => {
            const next = new Set(prev);
            if (next.has(comboKey)) next.delete(comboKey);
            else next.add(comboKey);
            return next;
        });
    };

    const clearRowSelection = () => setSelectedRowKeys(new Set());

    const handleApplyBulkPrice = (field) => {
        const raw = String(bulkPrices[field] ?? "").trim();
        if (activeSelectedKeys.length === 0 || raw === "") return;
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) return;

        const setterMap = {
            purchasePrice: setRowPrices,
            retailPrice: setRowRetailPrices,
            mrp: setRowMrps,
        };
        const setter = setterMap[field];
        if (!setter) return;

        let skippedLocked = 0;
        setter((prev) => {
            const next = { ...prev };
            for (const key of activeSelectedKeys) {
                if (field === "purchasePrice" && isRowPriceLocked(key)) {
                    skippedLocked += 1;
                    continue;
                }
                next[key] = raw;
            }
            return next;
        });
        if (skippedLocked > 0) {
            toast("Skipped locked Paid replacement row(s). Double-click a row to unlock its price.");
        }
        setBulkPrices((prev) => ({ ...prev, [field]: "" }));
    };

    // Live Totals (Gross Goods Value vs Already Paid Replacement Credit vs Net Payable)
    const liveTotals = combinations.reduce(
        (acc, combo) => {
            const m = computeRowMetrics(combo.join(","));
            acc.grossGoodsSubtotal = round2(acc.grossGoodsSubtotal + m.grossRowCost);
            acc.totalReplacementCredit = round2(acc.totalReplacementCredit + m.alreadyPaidForRep);
            acc.totalReplacementUnits += m.repQty;
            acc.totalReplacementPriceDiff = round2(acc.totalReplacementPriceDiff + m.priceDiffTotal);
            acc.totalReturnSendingExtra += m.sendingExtraForRep;
            acc.totalEnteredUnits += m.qty;
            return acc;
        },
        {
            grossGoodsSubtotal: 0,
            totalReplacementCredit: 0,
            totalReplacementUnits: 0,
            totalReplacementPriceDiff: 0,
            totalReturnSendingExtra: 0,
            totalEnteredUnits: 0,
        }
    );

    const hasAnyReplacementTakeBack = liveTotals.totalReplacementUnits > 0;
    const rawPayableSubtotal = round2(liveTotals.grossGoodsSubtotal - liveTotals.totalReplacementCredit);
    const subtotal = Math.max(0, rawPayableSubtotal);

    // Grand Total (Payable Goods + optionally included Shipping & Extra Cost)
    const effectiveShippingInTotal = includeShippingInTotal ? (Number(shippingCost) || 0) : 0;
    const effectiveExtraInTotal = includeExtraInTotal ? (Number(extraCost) || 0) : 0;
    const rawGrandTotal = round2(rawPayableSubtotal + effectiveShippingInTotal + effectiveExtraInTotal);
    const grandTotal = Math.max(0, rawGrandTotal);
    const leftoverSupplierCredit = rawGrandTotal < 0 ? round2(Math.abs(rawGrandTotal)) : 0;
    const totalEnteredUnits = liveTotals.totalEnteredUnits;
    const totalExtraFeesForProfit = Math.round(Math.max(0, (Number(shippingCost) || 0) + (Number(extraCost) || 0)));

    // Live Paid & Due Calculation
    const currentPaid = grandTotal === 0
        ? 0
        : (paidAmount === "" ? 0 : (Number(paidAmount) || 0));
    const dueAmount = Math.max(0, round2(grandTotal - currentPaid));

    // Dynamic Payment Status
    const paymentStatus = grandTotal === 0 ? "paid" : (currentPaid >= grandTotal ? "paid" : (currentPaid > 0 ? "partial" : "due"));

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Filter products from existing catalog products
    const filteredProducts = productsName?.filter((prod) =>
        prod?.name?.toLowerCase().includes(searchQuery.toLowerCase().trim())
    ) || [];

    const getAttributeValues = (attr) => {
        if (Array.isArray(attr?.values)) return attr.values.filter(Boolean);
        if (Array.isArray(attr?.value)) return attr.value.filter(Boolean);
        return [];
    };

    // Generate cartesian combinations from fetched variant attributes (or single row for simple product)
    const generateCombinations = (attrs, currentRemoved = removedCombination.current, forceSimple = false) => {
        const validAttrs = (attrs || []).filter(attr => getAttributeValues(attr).length > 0);
        if (validAttrs.length === 0 || forceSimple) {
            const defaultCombo = ["Standard"];
            setCombinations([defaultCombo]);
            return;
        }

        const valueArrays = validAttrs.map(attr => getAttributeValues(attr));

        let combination = [[]];
        for (const singleArrayValue of valueArrays) {
            combination = combination.flatMap(a =>
                singleArrayValue.map(b => [...a, b])
            );
        }

        const removedInStr = (currentRemoved || []).map(item => item.join(","));
        const filtered = combination.filter(item => !removedInStr.includes(item.join(",")));
        setCombinations(filtered);
    };

    // Trigger API call when product is selected
    const handleSelectProduct = async (prod) => {
        setSelectedProduct(prod);
        setSearchQuery("");
        setIsDropdownOpen(false);
        removedCombination.current = [];
        setCombinations([]);
        setIMEIs([]);
        setRowPrices({});
        setRowRetailPrices({});
        setRowMrps({});
        setRowQuantities({});
        setSelectedRowKeys(new Set());
        setBulkPrices({ purchasePrice: "", retailPrice: "", mrp: "" });
        setTakeBackOverrides({});
        setUnlockedPriceRows({});
        setUnlockModalComboKey(null);
        setPaidAmount("");

        if (!prod?._id) return;

        setLoadingVariants(true);
        try {
            const { data } = await axiosInstance.get(`/product/variants/${prod._id}`);
            const attrs = Array.isArray(data?.variantAttributes) ? data.variantAttributes : [];
            const isSimple = data?.productType === "simple" || (attrs.length === 0 && (!data?.variantTypes || data.variantTypes.length === 0));
            setIsSimpleProduct(isSimple);
            setVariantAttributes(attrs);

            if (data?.hasImei !== undefined) {
                setHasIMEI(Boolean(data.hasImei));
            }

            generateCombinations(attrs, [], isSimple);

        } catch (error) {
            console.error("Error fetching product variants:", error);
            toast.error("Failed to fetch product variants");
            setVariantAttributes([]);
            setCombinations([]);
            setIsSimpleProduct(false);
        } finally {
            setLoadingVariants(false);
        }
    };

    useEffect(() => {
        handleSelectProductRef.current = handleSelectProduct;
    });

    // Pre-select target product when navigated with ?productId=...
    useEffect(() => {
        if (!urlProductId || appliedUrlProductIdRef.current === urlProductId) return;
        if (!Array.isArray(productsName) || productsName.length === 0) return;

        const matched = productsName.find((p) => String(p._id) === String(urlProductId));
        if (!matched) return;

        const timer = setTimeout(() => {
            appliedUrlProductIdRef.current = urlProductId;
            handleSelectProductRef.current?.(matched);
        }, 0);
        return () => clearTimeout(timer);
    }, [urlProductId, productsName]);

    // Pre-select supplier when navigated with ?supplierId=...
    useEffect(() => {
        if (!urlSupplierId || appliedUrlSupplierIdRef.current === urlSupplierId) return;
        if (!Array.isArray(suppliersName) || suppliersName.length === 0) return;

        const matchedSup = suppliersName.find((s) => String(s._id) === String(urlSupplierId));
        if (!matchedSup) return;

        const timer = setTimeout(() => {
            appliedUrlSupplierIdRef.current = urlSupplierId;
            setSelectedSupplierId(String(matchedSup._id));
        }, 0);
        return () => clearTimeout(timer);
    }, [urlSupplierId, suppliersName]);

    const handleClearProduct = () => {
        setSelectedProduct(null);
        setSearchQuery("");
        setVariantAttributes([]);
        setCombinations([]);
        setIMEIs([]);
        setRowPrices({});
        setRowRetailPrices({});
        setRowMrps({});
        setRowQuantities({});
        setSelectedRowKeys(new Set());
        setBulkPrices({ purchasePrice: "", retailPrice: "", mrp: "" });
        setTakeBackOverrides({});
        setUnlockedPriceRows({});
        setUnlockModalComboKey(null);
        setPaidAmount("");
        setIsSimpleProduct(false);
        removedCombination.current = [];
    };

    const removeCombination = (single) => {
        if (isSimpleProduct) return;
        const key = single.join(",");
        removedCombination.current.push(single);
        setCombinations((prev) =>
            prev.filter((combination) => combination.join(",") !== key)
        );
        setRowPrices(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
        setRowRetailPrices(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
        setRowMrps(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
        setRowQuantities(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
        setSelectedRowKeys(prev => {
            if (!prev.has(key)) return prev;
            const next = new Set(prev);
            next.delete(key);
            return next;
        });
    };

    const regenerateCombination = () => {
        if (!selectedProduct) {
            toast.error("Please select a target catalog product first!");
            return;
        }
        if (isSimpleProduct) {
            setCombinations([["Standard"]]);
            return;
        }
        removedCombination.current = [];
        generateCombinations(variantAttributes, [], false);
    };

    // IMEI Handlers
    const openModal = (activeKey) => {
        setActiveComboModal(activeKey.join(","));
        setImei1Input("");
        setImei2Input("");
        modalRef.current?.showModal();
        setTimeout(() => {
            imei1InputRef.current?.focus();
        }, 100);
    };

    // Helper to check if an IMEI already exists across any combination
    const isImeiAlreadyPresent = (candidate) => {
        if (!candidate) return false;
        const lower = candidate.trim().toLowerCase();
        if (!lower) return false;
        return IMEIs.some(obj => {
            const list = Object.values(obj)[0] || [];
            return list.some(item => {
                if (typeof item === 'string') {
                    return item.trim().toLowerCase() === lower;
                }
                if (item && typeof item === 'object') {
                    const im1 = (item.imei1 || "").trim().toLowerCase();
                    const im2 = (item.imei2 || "").trim().toLowerCase();
                    return im1 === lower || (im2 && im2 === lower);
                }
                return false;
            });
        });
    };

    const handleAddUnit = () => {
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

        if (isImeiAlreadyPresent(val1)) {
            toast.error(`IMEI 1 "${val1}" has already been added!`);
            imei1InputRef.current?.focus();
            return;
        }

        if (val2 && isImeiAlreadyPresent(val2)) {
            toast.error(`IMEI 2 "${val2}" has already been added!`);
            imei2InputRef.current?.focus();
            return;
        }

        const newUnit = { imei1: val1, imei2: val2 || "" };

        setIMEIs(prev => {
            const prevObj = prev.find(obj => obj[activeComboModal]);
            if (prevObj) {
                const list = prevObj[activeComboModal] || [];
                return prev.map(obj =>
                    obj[activeComboModal] ? { [activeComboModal]: [...list, newUnit] } : obj
                );
            }
            return [...prev, { [activeComboModal]: [newUnit] }];
        });

        setImei1Input("");
        setImei2Input("");
        setTimeout(() => {
            imei1InputRef.current?.focus();
        }, 50);
    };

    const handleRemoveIMEI = (unitToRemove) => {
        const targetImei1 = typeof unitToRemove === 'object' ? unitToRemove.imei1 : unitToRemove;
        setIMEIs(prev => {
            return prev.map(obj => {
                if (!obj[activeComboModal]) return obj;
                const filteredArray = obj[activeComboModal].filter(u => {
                    const uImei1 = typeof u === 'object' ? u.imei1 : u;
                    return uImei1 !== targetImei1;
                });
                return { [activeComboModal]: filteredArray };
            });
        });
    };

    const handleClearAllIMEIsForCombo = () => {
        setIMEIs(prev => {
            return prev.map(obj => {
                if (!obj[activeComboModal]) return obj;
                return { [activeComboModal]: [] };
            });
        });
    };

    const IMEIsToMap = IMEIs.find(obj => obj[activeComboModal])?.[activeComboModal] || [];

    const successSwal = (purchaseId) => {
        showSwal({
            title: "Purchase Recorded Successfully!",
            text: "Stock and variant inventory have been updated.",
            icon: "success",
            showCancelButton: true,
            confirmButtonText: "View Purchase",
            cancelButtonText: "Add Another Purchase",
            confirmButtonColor: "#2563eb",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        }).then((result) => {
            if (result.isConfirmed) {
                router.push(purchaseId ? `/purchase/${purchaseId}` : "/purchase");
            }
        });
    };

    const resetFormPage = (formEl) => {
        if (formEl?.reset) {
            formEl.reset();
        }
        setVariantAttributes([]);
        setCombinations([]);
        setIMEIs([]);
        setImei1Input("");
        setImei2Input("");
        setHasIMEI(false);
        setIsSimpleProduct(false);
        removedCombination.current = [];
        setSelectedProduct(null);
        setSearchQuery("");
        setIsDropdownOpen(false);
        setSelectedSupplierId("");
        setPurchaseDate(getDhakaDateStr());
        setRowPrices({});
        setRowRetailPrices({});
        setRowMrps({});
        setRowQuantities({});
        setSelectedRowKeys(new Set());
        setBulkPrices({ purchasePrice: "", retailPrice: "", mrp: "" });
        setTakeBackOverrides({});
        setUnlockedPriceRows({});
        setUnlockModalComboKey(null);
        setPaidAmount("");
        setShippingCost(0);
        setExtraCost(0);
        setIncludeShippingInTotal(false);
        setIncludeExtraInTotal(false);
        setPaymentMethod("Cash");
        setPaymentNote("");
    };

    // Form Submission
    const handleSavePurchase = async (e) => {
        e.preventDefault();
        const form = e.target;
        const formData = Object.fromEntries(new FormData(form));

        if (!selectedProduct?._id) {
            toast.error("Please select a target catalog product!");
            return;
        }

        if (!formData.supplierId) {
            toast.error("Please select a supplier!");
            return;
        }

        if (!formData.condition) {
            toast.error("Please select product condition!");
            return;
        }

        if (combinations.length === 0) {
            toast.error("No variant combinations available to purchase for this product!");
            return;
        }

        if (grandTotal > 0 && (paidAmount === "" || paidAmount === null || paidAmount === undefined)) {
            toast.error("Paid amount is required and cannot be empty! (Enter 0 if unpaid)");
            return;
        }

        if (currentPaid < 0) {
            toast.error("Paid amount cannot be negative!");
            return;
        }

        if (currentPaid > grandTotal) {
            toast.error(`Paid amount cannot exceed Grand Total (৳${grandTotal.toLocaleString()})!`);
            return;
        }

        if (!paymentMethod) {
            toast.error("Please select a payment method!");
            return;
        }

        const matchedSupplier = suppliersName?.find(s => s._id === formData.supplierId);
        if (matchedSupplier) {
            formData.supplier = {
                supplierId: formData.supplierId,
                name: matchedSupplier.name,
                type: "vendor"
            };
            formData.supplierName = matchedSupplier.name;
        }
        formData.productName = selectedProduct.name;

        const activeVariants = isSimpleProduct ? [] : variantAttributes.filter(v => getAttributeValues(v).length > 0);
        const allowSkippingZeroRows = !isSimpleProduct && combinations.length > 1 && Number(pendingReturnData?.totalPendingUnits) > 0;

        const variants = [];
        for (let index = 0; index < combinations.length; index++) {
            const combination = combinations[index];
            const comboKey = combination.join(",");
            const rowMetrics = computeRowMetrics(comboKey);
            const attributes = isSimpleProduct
                ? []
                : combination.map((val, i) => ({
                    name: activeVariants[i]?.name || `Option ${i + 1}`,
                    value: val
                }));

            const rowNum = index + 1;
            const title = isSimpleProduct ? "Standard Item" : combination.join(" / ");

            const imeiList = IMEIs.find(obj => obj[comboKey])?.[comboKey] || [];
            let quantity = 0;

            if (hasIMEI) {
                quantity = imeiList.length;
                if (quantity === 0) {
                    if (allowSkippingZeroRows) {
                        delete formData[`barcode${rowNum}`];
                        delete formData[`purchasePrice${rowNum}`];
                        delete formData[`retailPrice${rowNum}`];
                        delete formData[`mrp${rowNum}`];
                        delete formData[`quantity${rowNum}`];
                        continue;
                    }
                    toast.error(`Please add at least one IMEI for ${title} (Row ${rowNum})!`);
                    return;
                }
            } else {
                const rawQty = getEffectiveRowQtyInput(comboKey) || formData[`quantity${rowNum}`];
                if (allowSkippingZeroRows && (rawQty === undefined || rawQty === "" || Number(rawQty) === 0)) {
                    delete formData[`barcode${rowNum}`];
                    delete formData[`purchasePrice${rowNum}`];
                    delete formData[`retailPrice${rowNum}`];
                    delete formData[`mrp${rowNum}`];
                    delete formData[`quantity${rowNum}`];
                    continue;
                }
                if (rawQty === undefined || rawQty === "" || isNaN(Number(rawQty)) || Number(rawQty) <= 0) {
                    toast.error(`Quantity must be at least 1 for ${title} (Row ${rowNum})!`);
                    return;
                }
                quantity = Number(rawQty);
            }

            const rawBarcode = (formData[`barcode${rowNum}`] || rowMetrics.info?.barcode || "").trim();
            if (!rawBarcode) {
                toast.error(`Barcode is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawPurchasePrice = rowMetrics.locked
                ? String(rowMetrics.prevUnitPrice)
                : (getEffectiveRowPrice(comboKey) || formData[`purchasePrice${rowNum}`]);
            if (rawPurchasePrice === undefined || rawPurchasePrice === "" || isNaN(Number(rawPurchasePrice)) || Number(rawPurchasePrice) < 0) {
                toast.error(`Purchase Price is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawRetailPrice = getEffectiveRetailPrice(comboKey) || formData[`retailPrice${rowNum}`];
            if (rawRetailPrice === undefined || rawRetailPrice === "" || isNaN(Number(rawRetailPrice)) || Number(rawRetailPrice) < 0) {
                toast.error(`Retail Price is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawMrp = getEffectiveMrp(comboKey) || formData[`mrp${rowNum}`];
            if (rawMrp === undefined || rawMrp === "" || isNaN(Number(rawMrp)) || Number(rawMrp) < 0) {
                toast.error(`MRP is required for ${title} (Row ${rowNum})!`);
                return;
            }

            delete formData[`barcode${rowNum}`];
            delete formData[`purchasePrice${rowNum}`];
            delete formData[`retailPrice${rowNum}`];
            delete formData[`mrp${rowNum}`];
            delete formData[`quantity${rowNum}`];

            variants.push({
                combination: isSimpleProduct ? [] : combination,
                title: isSimpleProduct ? "Standard" : combination.join(" / "),
                attributes,
                barcode: rawBarcode,
                purchasePrice: Number(rawPurchasePrice),
                retailPrice: Number(rawRetailPrice),
                mrp: Number(rawMrp),
                imeis: imeiList,
                quantity,
                ...(rowMetrics.takingBack && rowMetrics.repQty > 0
                    ? {
                        takeBackReplacement: true,
                        requestedReplacementQty: rowMetrics.repQty,
                        isPriceUnlocked: !rowMetrics.locked,
                    }
                    : {}),
            });
        }

        const totalQuantity = variants.reduce((sum, v) => sum + (Number(v.quantity) || 0), 0);
        if (totalQuantity === 0) {
            toast.error("Please enter quantity or add IMEIs for at least one item!");
            return;
        }

        // Numeric conversions & structure
        formData.productType = isSimpleProduct ? "simple" : "variable";
        formData.warranty = Number(formData.warranty) || 0;
        formData.shippingCost = Number(shippingCost) || 0;
        formData.extraCost = Number(extraCost) || 0;
        formData.includeShippingInTotal = includeShippingInTotal;
        formData.includeExtraInTotal = includeExtraInTotal;
        formData.variantTypes = isSimpleProduct ? [] : activeVariants.map(v => v.name);
        formData.variantAttributes = isSimpleProduct ? [] : variantAttributes;
        formData.variants = variants;
        formData.hasImei = hasIMEI;
        formData.purchaseType = "wholesale";

        // Payment & Settlement Accounting
        formData.subtotal = subtotal;
        formData.totalCost = grandTotal;
        formData.paidAmount = currentPaid;
        formData.dueAmount = dueAmount;
        formData.paymentStatus = paymentStatus;
        formData.paymentMethod = paymentMethod || "Cash";
        formData.paymentNote = paymentNote.trim();
        formData.payments = currentPaid > 0 ? [
            {
                amount: currentPaid,
                method: paymentMethod || "Cash",
                date: purchaseDate ? new Date(purchaseDate) : new Date(),
                note: paymentNote.trim() || "Initial payment upon purchase"
            }
        ] : [];
        if (session?.user) {
            formData.paidBy = {
                id: session.user.id || null,
                name: session.user.name || session.user.email || "Admin",
                email: session.user.email || "",
            };
        }

        const toastId = toast.loading("Saving purchase record...");
        setSubmitting(true);
        try {
            const { data: result } = await axiosInstance.post("/purchase", formData);
            if (!result.insertedId && !result.acknowledged) {
                throw new Error("Failed to save purchase");
            }
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["returns-list"] }),
                queryClient.invalidateQueries({ queryKey: ["pending-returns-by-product"] }),
                queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                queryClient.invalidateQueries({ queryKey: ["supplier-details"] }),
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["product-details"] }),
                queryClient.invalidateQueries({ queryKey: ["products-for-pos"] }),
                queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
            ]);
            toast.dismiss(toastId);
            resetFormPage(form);
            successSwal(result?.insertedId || result?._id);
        } catch (error) {
            toast.error(error.message || "Something went wrong", { id: toastId });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <form onSubmit={handleSavePurchase} className="max-w-7xl mx-auto py-8 px-4 space-y-6">
                {/* Page Header */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <Link href="/product" className="btn btn-sm btn-ghost p-1.5 hover:bg-slate-100 text-slate-700">
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900">New Purchase</h1>
                            <p className="text-sm text-slate-500 mt-0.5">Receive inventory stock, set supplier terms, and register hardware IMEIs.</p>
                        </div>
                    </div>

                    <Link href="/product" className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300">
                        View Products
                    </Link>
                </div>

                {/* Section 1: Purchase & Product Details */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex items-center gap-2.5">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">1</span>
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">Purchase Information</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Select the target catalog product and specify supplier terms.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {/* Select Catalog Product (Search & Select Combobox) */}
                        <div ref={dropdownRef} className="md:col-span-2 flex flex-col gap-1.5 relative">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Target Product <span className="text-rose-500">*</span>
                            </label>

                            {/* Hidden input to pass productId with standard form submission */}
                            <input type="hidden" name="productId" value={selectedProduct?._id || ""} />

                            <div className="relative flex items-center">
                                <input type="text" placeholder="Search existing catalog products..." value={selectedProduct ? selectedProduct.name : searchQuery} onChange={(e) => { setSearchQuery(e.target.value); if (selectedProduct) handleClearProduct(); setIsDropdownOpen(true); }} onFocus={() => setIsDropdownOpen(true)} className="input w-full pl-9 pr-16 border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm" />
                                <Search size={16} className="absolute left-3 text-slate-400 pointer-events-none" />

                                <div className="absolute right-3 flex items-center gap-1.5">
                                    {loadingVariants && (
                                        <span className="loading loading-spinner loading-xs text-blue-600"></span>
                                    )}
                                    {selectedProduct && (
                                        <button type="button" onClick={handleClearProduct} title="Clear selection" className="text-slate-400 hover:text-rose-500 p-0.5 transition-colors cursor-pointer">
                                            <X size={14} />
                                        </button>
                                    )}
                                    <button type="button" onClick={() => setIsDropdownOpen(prev => !prev)} title="Toggle dropdown" className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer">
                                        <ChevronDown size={16} className={`transition-transform duration-200 ${isDropdownOpen ? "rotate-180" : ""}`} />
                                    </button>
                                </div>
                            </div>

                            {/* Dropdown Menu */}
                            {isDropdownOpen && (
                                <ul className="absolute z-30 left-0 right-0 top-full mt-1.5 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-sm">
                                    {filteredProducts.length === 0 ? (
                                        <li className="px-4 py-3 text-xs text-slate-400 text-center">
                                            No product found matching &quot;{searchQuery}&quot;
                                        </li>
                                    ) : (
                                        filteredProducts.map((prod) => {
                                            const isSelected = selectedProduct?._id === prod._id;
                                            return (
                                                <li key={prod._id} onClick={() => handleSelectProduct(prod)} className={`px-4 py-2.5 flex items-center justify-between cursor-pointer hover:bg-blue-50/60 transition-colors ${isSelected ? "bg-blue-50 text-blue-600 font-semibold" : "text-slate-800"}`}>
                                                    <span>{prod.name}</span>
                                                    {isSelected && <Check size={16} className="text-blue-600" />}
                                                </li>
                                            );
                                        })
                                    )}
                                </ul>
                            )}
                        </div>

                        {/* Supplier with Add Supplier Quick Modal */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Supplier / Vendor <span className="text-rose-500">*</span>
                            </label>
                            <div className="flex gap-2 items-center">
                                <select
                                    required
                                    name="supplierId"
                                    value={selectedSupplierId}
                                    onChange={(e) => {
                                        setSelectedSupplierId(e.target.value);
                                        setTakeBackOverrides({});
                                        setUnlockedPriceRows({});
                                        setUnlockModalComboKey(null);
                                    }}
                                    className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm"
                                >
                                    <option value="">Select Supplier</option>
                                    {suppliersName?.map((sup) => (
                                        <option key={sup._id} value={sup._id}>{sup.name}</option>
                                    ))}
                                </select>
                                <AddSupplier onSuccess={(newId) => setSelectedSupplierId(newId)} refetch={refetchSuppliers} className="btn btn-square shrink-0 border-slate-300 hover:bg-slate-100">
                                    <Plus size={18} />
                                </AddSupplier>
                            </div>
                        </div>

                        {/* Invoice / Bill No */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Purchase Invoice / Challan #
                            </label>
                            <input name="invoiceNo" type="text" placeholder="e.g. PO-2026-001" className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm" />
                        </div>

                        {/* Purchase Date */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Purchase Date
                            </label>
                            <input name="purchaseDate" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm" />
                        </div>

                        {/* Condition */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Condition <span className="text-rose-500">*</span>
                            </label>
                            <select required name="condition" defaultValue="new" className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm">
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
                            <input name="warranty" type="number" min="0" placeholder="e.g. 12" className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm" />
                        </div>

                        {/* Shipping Cost */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Shipping Cost
                            </label>
                            <input
                                name="shippingCost"
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                value={shippingCost || ""}
                                onChange={(e) => setShippingCost(e.target.value)}
                                className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        {/* Extra Cost */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Extra Cost
                            </label>
                            <input
                                name="extraCost"
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                value={extraCost || ""}
                                onChange={(e) => setExtraCost(e.target.value)}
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
                                <p className="text-xs text-slate-500 mt-0.5">Set purchase cost, retail price, stock quantity, barcode, and IMEI tracking.</p>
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
                                <input onChange={(e) => setHasIMEI(e.target.checked)} checked={hasIMEI} type="checkbox" name="hasImei" className="checkbox checkbox-sm" />
                                <span className="text-xs font-semibold tracking-wide">TRACK IMEI</span>
                            </label>
                            {!isSimpleProduct && (
                                <button onClick={regenerateCombination} type="button" className="btn btn-sm bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200 group gap-1.5">
                                    <RefreshCw size={15} className="group-hover:rotate-180 duration-300" /> Regenerate
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Variant Attributes badges (if loaded) */}
                    {isSimpleProduct ? (
                        <div className="flex items-center gap-2 pt-1 pb-1">
                            <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold px-2.5 py-1">
                                Simple Product (Single Stock Item)
                            </span>
                        </div>
                    ) : variantAttributes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 pb-1">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Loaded Attributes:</span>
                            {variantAttributes.map((attr, idx) => {
                                const vals = getAttributeValues(attr);
                                if (vals.length === 0) return null;
                                return (
                                    <div key={idx} className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-xs text-slate-700">
                                        <span className="font-semibold text-blue-700">{attr.name}:</span>
                                        <span className="text-blue-900">{vals.join(", ")}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Step 3: Sent to Supplier Replacement Banner */}
                    {Number(pendingReturnData?.totalPendingUnits) > 0 && (
                        <div className="rounded-xl border border-indigo-300 bg-indigo-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-indigo-950">
                            <div className="flex items-start sm:items-center gap-2">
                                <Truck size={16} className="text-indigo-700 shrink-0 mt-0.5 sm:mt-0" />
                                <span>
                                    <strong>{pendingReturnData.totalPendingUnits}</strong> damaged{" "}
                                    {pendingReturnData.totalPendingUnits === 1 ? "unit sent" : "units sent"} to this supplier for{" "}
                                    <strong>{selectedProduct?.name}</strong>{" "}
                                    {pendingReturnData.totalPendingUnits === 1 ? "is" : "are"} ready to take back!
                                    {" "}Purchase price is locked as <strong>Paid (৳0 payable)</strong> — double-click the locked price to unlock if price changed.
                                    {Number(pendingReturnData?.totalSendingCost) > 0 && (
                                        <span className="ml-1.5 inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px]">
                                            Sending Extra Cost: +৳{Number(pendingReturnData.totalSendingCost).toLocaleString()}
                                        </span>
                                    )}
                                </span>
                            </div>
                            {Array.isArray(pendingReturnData?.records) && pendingReturnData.records.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSettlePendingTarget(pendingReturnData.records)}
                                    className="btn btn-xs h-7 px-3 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-300 font-bold gap-1 shrink-0 cursor-pointer"
                                >
                                    <RotateCcw size={11} />
                                    Refund / Refused Instead
                                </button>
                            )}
                        </div>
                    )}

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
                                            <span className="loading loading-spinner loading-md text-blue-600"></span>
                                            <p className="text-xs text-slate-400 mt-2">Fetching variant combinations for {selectedProduct?.name}...</p>
                                        </td>
                                    </tr>
                                ) : combinations.length === 0 ? (
                                    <tr>
                                        <td colSpan={(hasIMEI ? 9 : 8) + (showBulkControls ? 1 : 0)} className="text-center py-6 text-xs text-slate-400">
                                            {selectedProduct
                                                ? "This product has no variant combinations defined in the catalog."
                                                : "Please select a target catalog product above to load combinations."}
                                        </td>
                                    </tr>
                                ) : (
                                    combinations.map((combination, index) => {
                                        const comboKey = combination.join(",");
                                        const IMEI = IMEIs.find(obj => obj[comboKey])?.[comboKey] || [];
                                        const rowMetrics = computeRowMetrics(comboKey);
                                        const pendingInfo = rowMetrics.info;
                                        const hasPendingReturn = rowMetrics.hasSentReturn;
                                        const isTakingBack = rowMetrics.takingBack;
                                        const isLocked = rowMetrics.locked;
                                        const effectivePriceValue = getEffectiveRowPrice(comboKey);
                                        const isSelected = showBulkControls && selectedRowKeys.has(comboKey);
                                        const allowZeroSkip = !isSimpleProduct && combinations.length > 1 && Number(pendingReturnData?.totalPendingUnits) > 0;
                                        const rowHasQty = rowMetrics.qty > 0;
                                        const requireRowFields = !allowZeroSkip || rowHasQty;
                                        const diffUnits = Math.max(1, rowMetrics.repQty || rowMetrics.sentQty);
                                        const displayDiffTotal = round2(rowMetrics.priceDiffPerUnit * diffUnits);

                                        return (
                                            <tr
                                                key={comboKey}
                                                className={`*:px-3 border-b transition-colors ${hasPendingReturn && isSelected
                                                        ? "bg-indigo-100/80 hover:bg-indigo-100 border-indigo-300 border-l-4 border-l-blue-600"
                                                        : hasPendingReturn
                                                            ? "bg-indigo-50/75 hover:bg-indigo-50 border-indigo-200 border-l-4 border-l-indigo-500"
                                                            : isSelected
                                                                ? "bg-blue-50/70 hover:bg-blue-50 border-blue-200"
                                                                : "hover:bg-slate-50 border-slate-100"
                                                    }`}
                                            >
                                                {showBulkControls && (
                                                    <td className=" text-center p-0">
                                                        <label className='p-3 cursor-pointer'>
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => toggleRowSelection(comboKey)}
                                                                aria-label={`Select variant ${index + 1}`}
                                                                className="checkbox checkbox-xs checkbox-primary"
                                                            />
                                                        </label>
                                                    </td>
                                                )}
                                                <th className="text-slate-500 font-normal">{index + 1}</th>
                                                <td className="min-w-44">
                                                    <div className="space-y-1.5">
                                                        {isSimpleProduct ? (
                                                            <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold">
                                                                Standard Item
                                                            </span>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {combination.map((value, i) => (
                                                                    <span key={i} className="badge badge-sm bg-slate-100 text-slate-700 border-slate-200 font-medium">
                                                                        {value}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}

                                                        {hasPendingReturn && (
                                                            <div className="space-y-1.5">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
                                                                        <Truck size={10} />
                                                                        {pendingInfo.pendingQty} Sent to Supplier
                                                                    </span>
                                                                    {Number(pendingInfo.totalSendingCost) > 0 && (
                                                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                                                                            +৳{Number(pendingInfo.totalSendingCost).toLocaleString()} Extra
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-900 cursor-pointer select-none">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={isTakingBack}
                                                                            onChange={(e) => {
                                                                                const checked = e.target.checked;
                                                                                setTakeBackOverrides((prev) => ({
                                                                                    ...prev,
                                                                                    [comboKey]: checked,
                                                                                }));
                                                                                if (!checked) {
                                                                                    setUnlockedPriceRows((prev) => {
                                                                                        const next = { ...prev };
                                                                                        delete next[comboKey];
                                                                                        return next;
                                                                                    });
                                                                                }
                                                                            }}
                                                                            className="checkbox checkbox-xs checkbox-primary rounded"
                                                                        />
                                                                        <span>Take back replacement</span>
                                                                    </label>
                                                                    {Array.isArray(pendingInfo.records) && pendingInfo.records.length > 0 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSettlePendingTarget(pendingInfo.records)}
                                                                            className="text-[10px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                                                                        >
                                                                            Refund/Refused?
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                {Array.isArray(pendingInfo.pendingImeis) && pendingInfo.pendingImeis.length > 0 ? (
                                                                    <div className="flex flex-wrap gap-1">
                                                                        {pendingInfo.pendingImeis.map((im, i) => (
                                                                            <span key={im.imei1 || i} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-indigo-200 font-mono text-[10px] text-indigo-900">
                                                                                <Smartphone size={9} /> {im.imei1}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : pendingInfo.barcode ? (
                                                                    <div className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-900">
                                                                        <Barcode size={10} /> {pendingInfo.barcode}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    <input
                                                        key={`bar-${comboKey}-${pendingInfo?.barcode || "std"}`}
                                                        required={requireRowFields}
                                                        name={`barcode${index + 1}`}
                                                        defaultValue={pendingInfo?.barcode || ""}
                                                        type="text"
                                                        placeholder="Scan or enter barcode"
                                                        className="input input-sm input-bordered border-slate-300 bg-white w-44 text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td className="min-w-44">
                                                    {isTakingBack && isLocked ? (
                                                        <div className="space-y-1">
                                                            <input
                                                                type="hidden"
                                                                name={`purchasePrice${index + 1}`}
                                                                value={String(rowMetrics.prevUnitPrice)}
                                                            />
                                                            <div
                                                                onDoubleClick={() => setUnlockModalComboKey(comboKey)}
                                                                title="Double-click to unlock and adjust replacement price"
                                                                className="h-8 px-2.5 rounded-lg bg-emerald-50/90 border border-emerald-300 flex items-center justify-between gap-2 cursor-pointer select-none hover:bg-emerald-100/70 transition-colors"
                                                            >
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <Lock size={12} className="text-emerald-700 shrink-0" />
                                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wide shrink-0">
                                                                        Paid
                                                                    </span>
                                                                    <span className="font-mono text-xs font-bold text-emerald-900 truncate">
                                                                        ৳{rowMetrics.prevUnitPrice.toLocaleString()}
                                                                    </span>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setUnlockModalComboKey(comboKey)}
                                                                    title="Unlock price"
                                                                    className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer shrink-0"
                                                                >
                                                                    <Unlock size={12} />
                                                                </button>
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 leading-tight">
                                                                Payable: <strong className="text-emerald-700">৳0</strong> • Double-click to unlock
                                                            </p>
                                                        </div>
                                                    ) : isTakingBack && !isLocked ? (
                                                        <div className="space-y-1">
                                                            <div className="flex items-center gap-1">
                                                                <input
                                                                    required={requireRowFields}
                                                                    name={`purchasePrice${index + 1}`}
                                                                    type="number"
                                                                    step="0.01"
                                                                    min="0"
                                                                    placeholder="0.00"
                                                                    value={effectivePriceValue}
                                                                    onChange={(e) => setRowPrices(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                                    className="input input-sm input-bordered w-28 bg-white border-indigo-400 font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    title="Reset to past price & lock"
                                                                    onClick={() => {
                                                                        setUnlockedPriceRows((prev) => {
                                                                            const next = { ...prev };
                                                                            delete next[comboKey];
                                                                            return next;
                                                                        });
                                                                        setRowPrices((prev) => {
                                                                            const next = { ...prev };
                                                                            delete next[comboKey];
                                                                            return next;
                                                                        });
                                                                    }}
                                                                    className="btn btn-xs h-8 px-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                                                                >
                                                                    <Lock size={12} />
                                                                </button>
                                                            </div>
                                                            {rowMetrics.priceDiffPerUnit > 0 ? (
                                                                <p className="text-[10px] font-bold text-rose-600 leading-tight tabular-nums">
                                                                    Extra Cost: +৳{Math.abs(displayDiffTotal).toLocaleString()}
                                                                    {diffUnits > 1 ? ` (+৳${rowMetrics.priceDiffPerUnit.toLocaleString()}/pc)` : ""}
                                                                    {" "}vs ৳{rowMetrics.prevUnitPrice.toLocaleString()}
                                                                </p>
                                                            ) : rowMetrics.priceDiffPerUnit < 0 ? (
                                                                <p className="text-[10px] font-bold text-emerald-700 leading-tight tabular-nums">
                                                                    Profit / Credit: +৳{Math.abs(displayDiffTotal).toLocaleString()}
                                                                    {diffUnits > 1 ? ` (-৳${Math.abs(rowMetrics.priceDiffPerUnit).toLocaleString()}/pc)` : ""}
                                                                    {" "}vs ৳{rowMetrics.prevUnitPrice.toLocaleString()}
                                                                </p>
                                                            ) : (
                                                                <p className="text-[10px] text-slate-500 leading-tight">
                                                                    Same as past price (৳{rowMetrics.prevUnitPrice.toLocaleString()}) • Payable: ৳0
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <input
                                                            required={requireRowFields}
                                                            name={`purchasePrice${index + 1}`}
                                                            type="number"
                                                            step="0.01"
                                                            min="0"
                                                            placeholder="0.00"
                                                            value={effectivePriceValue}
                                                            onChange={(e) => setRowPrices(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                            className="input input-sm input-bordered w-32 border-slate-300 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                        />
                                                    )}
                                                </td>
                                                <td>
                                                    <input
                                                        required={requireRowFields}
                                                        name={`retailPrice${index + 1}`}
                                                        value={getEffectiveRetailPrice(comboKey)}
                                                        onChange={(e) => setRowRetailPrices(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 bg-white w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        required={requireRowFields}
                                                        name={`mrp${index + 1}`}
                                                        value={getEffectiveMrp(comboKey)}
                                                        onChange={(e) => setRowMrps(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 bg-white w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    {hasIMEI ? (
                                                        <input key="imei-qty" name={`quantity${index + 1}`} value={IMEI.length} type="number" min="0" readOnly className="input input-sm input-bordered w-20 bg-blue-50 font-bold text-blue-700 border-blue-200 cursor-not-allowed focus:outline-none" />
                                                    ) : (
                                                        <input
                                                            required={requireRowFields}
                                                            key="manual-qty"
                                                            name={`quantity${index + 1}`}
                                                            value={getEffectiveRowQtyInput(comboKey)}
                                                            onChange={(e) => setRowQuantities(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                            type="number"
                                                            min={allowZeroSkip ? "0" : "1"}
                                                            placeholder="0"
                                                            className="input input-sm input-bordered w-20 border-slate-300 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                        />
                                                    )}
                                                </td>
                                                {hasIMEI && (
                                                    <td>
                                                        <button onClick={() => openModal(combination)} type="button" className="btn btn-xs  bg-blue-600 hover:bg-blue-700 text-white border-none font-medium text-sm">
                                                            IMEIs
                                                        </button>
                                                    </td>
                                                )}
                                                <td className="text-center">
                                                    {isSimpleProduct ? (
                                                        <span className="text-xs text-slate-400 font-medium">—</span>
                                                    ) : (
                                                        <button onClick={() => removeCombination(combination)} type="button" className="btn btn-ghost btn-xs btn-square text-rose-400 hover:bg-rose-50 hover:text-rose-600">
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
                    {/* Section Header */}
                    <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">
                                3
                            </span>
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Payment &amp; Settlement</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Settle upfront supplier payment and track outstanding due.</p>
                            </div>
                        </div>

                        {/* Dynamic Payment Status Badge */}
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

                    {/* 2-Column Grid: Left Inputs (Payment Method & Paid Amount in same line, Note in single row), Right Line-by-Line Breakdown */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pt-1">
                        {/* Left Side: Payment Inputs */}
                        <div className="space-y-4">
                            {/* Checkboxes: Include Shipping & Extra Cost in Supplier Bill */}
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
                            {/* <div className='flex-1'></div> */}
                            {/* Row 1: Payment Method (select) and Paid Amount in the same line */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                                {/* Input 1: Payment Method Select */}
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                        Payment Method <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        required
                                        name="paymentMethod"
                                        value={paymentMethod}
                                        onChange={(e) => setPaymentMethod(e.target.value)}
                                        className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm font-medium"
                                    >
                                        <option value="Cash">Cash</option>
                                        <option value="Bank Transfer">Bank Transfer</option>
                                        <option value="bKash">bKash</option>
                                        <option value="Nagad">Nagad</option>
                                        <option value="Rocket">Rocket</option>
                                        <option value="Cheque">Cheque</option>
                                    </select>
                                </div>

                                {/* Input 2: Paid Amount in same line */}
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                            Paid Amount <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setPaidAmount(0)}
                                                className={`px-2 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${paidAmount === 0 || paidAmount === "0"
                                                    ? "bg-rose-100 text-rose-700 border border-rose-200"
                                                    : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                                    }`}
                                                title="Set 0 (Due)"
                                            >
                                                0 (Due)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPaidAmount(grandTotal)}
                                                className={`px-2 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${Number(paidAmount) === grandTotal
                                                    ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                                                    : "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                                                    }`}
                                                title="Set Full Amount"
                                            >
                                                Full
                                            </button>
                                        </div>
                                    </div>
                                    <div className="relative flex items-center">
                                        <span className="absolute left-3.5 text-sm font-bold text-slate-400 select-none">৳</span>
                                        <input
                                            required={grandTotal > 0}
                                            name="paidAmount"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            disabled={grandTotal === 0}
                                            placeholder={grandTotal === 0 ? "0 (Already Paid)" : "0.00"}
                                            value={grandTotal === 0 ? "0" : paidAmount}
                                            onChange={(e) => setPaidAmount(e.target.value)}
                                            className={`w-full input pl-8 border-slate-300 focus:border-blue-400 focus:outline-none text-sm font-bold ${grandTotal === 0 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "text-slate-900"
                                                }`}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Row 2: Note / Reference in one single full row */}
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center justify-between">
                                    <span>Payment Reference / Note</span>
                                    <span className="text-[10px] text-slate-400 font-normal lowercase">optional</span>
                                </label>
                                <input
                                    name="paymentNote"
                                    type="text"
                                    placeholder={
                                        paymentMethod === "Cash"
                                            ? "e.g. Counter Cash Drawer / Petty cash"
                                            : paymentMethod === "Cheque"
                                                ? "e.g. Cheque #4521 / DBBL Bank"
                                                : paymentMethod === "Bank Transfer"
                                                    ? "e.g. Bank Account / Deposit Slip #"
                                                    : "e.g. TrxID / Transaction Reference #"
                                    }
                                    value={paymentNote}
                                    onChange={(e) => setPaymentNote(e.target.value)}
                                    className="w-full input border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm placeholder:text-slate-400"
                                />
                            </div>
                        </div>

                        {/* Right Side: Line-by-Line Breakdown Summary Card */}
                        <div className="bg-slate-50/90 rounded-2xl border border-slate-200 p-5 space-y-3.5">
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 font-medium">
                                    {hasAnyReplacementTakeBack ? "Goods Stock Value" : "Subtotal (Goods)"}
                                </span>
                                <span className="font-semibold text-slate-800">
                                    ৳{liveTotals.grossGoodsSubtotal.toLocaleString()}
                                </span>
                            </div>

                            {hasAnyReplacementTakeBack && (
                                <>
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-emerald-700 font-medium">
                                            Already Paid ({liveTotals.totalReplacementUnits} Replacement{" "}
                                            {liveTotals.totalReplacementUnits === 1 ? "Unit" : "Units"})
                                        </span>
                                        <span className="font-bold text-emerald-700">
                                            -৳{liveTotals.totalReplacementCredit.toLocaleString()}
                                        </span>
                                    </div>

                                    {liveTotals.totalReplacementPriceDiff !== 0 && (
                                        <div className="flex items-center justify-between text-xs">
                                            <span
                                                className={
                                                    liveTotals.totalReplacementPriceDiff > 0
                                                        ? "text-rose-600 font-semibold"
                                                        : "text-emerald-700 font-semibold"
                                                }
                                            >
                                                {liveTotals.totalReplacementPriceDiff > 0
                                                    ? "Replacement Extra Cost (Price Increase)"
                                                    : "Replacement Price Credit / Profit"}
                                            </span>
                                            <span
                                                className={`font-mono font-bold ${liveTotals.totalReplacementPriceDiff > 0
                                                        ? "text-rose-600"
                                                        : "text-emerald-700"
                                                    }`}
                                            >
                                                {liveTotals.totalReplacementPriceDiff > 0 ? "+" : "-"}৳
                                                {Math.abs(liveTotals.totalReplacementPriceDiff).toLocaleString()}
                                            </span>
                                        </div>
                                    )}

                                    {liveTotals.totalReturnSendingExtra > 0 && (
                                        <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                            Return sending extra cost (<strong>+৳{liveTotals.totalReturnSendingExtra.toLocaleString()}</strong>) will be attached <strong>only to the replacement product&apos;s batch extra cost</strong> for accurate profit.
                                        </div>
                                    )}
                                </>
                            )}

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
                                    <span className="text-[11px] text-slate-400 block">
                                        {hasAnyReplacementTakeBack && grandTotal === 0
                                            ? "Already paid via replacement"
                                            : "Payable to supplier"}
                                    </span>
                                </div>
                                <span className="text-xl font-black ">৳{grandTotal.toLocaleString()}</span>
                            </div>

                            {leftoverSupplierCredit > 0 && (
                                <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between">
                                    <span>Supplier Credit / Profit (Auto-applied to dues)</span>
                                    <span className="font-mono font-bold">+৳{leftoverSupplierCredit.toLocaleString()}</span>
                                </div>
                            )}

                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 font-medium">Paid Upfront</span>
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
                    <Link href="/product" className="btn btn-sm border-slate-300 text-slate-600 bg-white hover:bg-slate-100">
                        Cancel
                    </Link>
                    <button disabled={submitting} type="submit" className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm gap-2 px-6">
                        <Save size={16} /> Save Purchase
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
                            <h3 className="font-bold text-base text-slate-900">Add IMEI Serials</h3>
                            <p className="text-xs text-slate-500">
                                {activeComboModal ? `Variant: ${activeComboModal.split(',').join(' / ')}` : 'Enter hardware serials for this batch'}
                            </p>
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100">
                        {/* 2 Input fields + Add button */}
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
                                                if (isImeiAlreadyPresent(val1)) {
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

                        <p className="text-[11px] text-slate-400 mt-1.5">
                            Tip: After scanning IMEI 1, pressing Enter jumps to IMEI 2. Pressing Enter in IMEI 2 (even if blank) adds the unit.
                        </p>
                    </div>

                    {/* Added Units List */}
                    <div className="flex items-center justify-between mb-2 mt-5">
                        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                            Added Units ({IMEIsToMap.length})
                        </label>
                        {IMEIsToMap.length > 0 && (
                            <button
                                type="button"
                                onClick={handleClearAllIMEIsForCombo}
                                className="text-[11px] text-rose-500 hover:text-rose-700 font-medium cursor-pointer"
                            >
                                Clear All
                            </button>
                        )}
                    </div>

                    <div className="w-full min-h-32 max-h-72 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                        {IMEIsToMap.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-center text-slate-400">
                                <Scan size={26} className="mb-1 text-slate-300" />
                                <p className="text-xs font-medium text-slate-500">No units registered yet</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Scan or type IMEI 1 and optional IMEI 2 above.</p>
                            </div>
                        ) : (
                            IMEIsToMap.map((unit, idx) => {
                                const im1 = typeof unit === 'object' ? unit.imei1 : unit;
                                const im2 = typeof unit === 'object' ? unit.imei2 : "";
                                return (
                                    <div
                                        key={`${im1}-${idx}`}
                                        className="bg-white px-3 py-2 rounded-lg border border-slate-200 flex items-center justify-between text-xs font-mono text-slate-800 shadow-xs hover:border-slate-300 transition-all"
                                    >
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <span className="font-sans font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                #{idx + 1}
                                            </span>
                                            <div>
                                                <span className="text-[11px] font-sans font-semibold text-slate-500 mr-1.5">IMEI 1:</span>
                                                <span className="font-bold text-slate-900">{im1}</span>
                                            </div>
                                            {im2 ? (
                                                <div>
                                                    <span className="text-[11px] font-sans font-semibold text-slate-500 mr-1.5">IMEI 2:</span>
                                                    <span className="text-slate-700">{im2}</span>
                                                </div>
                                            ) : (
                                                <span className="text-[10px] font-sans text-slate-400 italic">(Single SIM)</span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveIMEI(unit)}
                                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                            title="Remove Unit"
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
                            Total Units: <strong className="text-slate-900">{IMEIsToMap.length}</strong>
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

            <SettleSupplierReturnModal
                key={
                    settlePendingTarget
                        ? `np-ret-${settlePendingTarget[0]?._id}`
                        : "np-ret-closed"
                }
                isOpen={Boolean(settlePendingTarget)}
                onClose={() => setSettlePendingTarget(null)}
                returnRecords={settlePendingTarget}
                onSettled={() => refetchPendingReturns()}
            />

            {/* Unlock Replacement Purchase Price Confirmation Modal */}
            {unlockModalComboKey && (() => {
                const unlockMetrics = computeRowMetrics(unlockModalComboKey);
                const variantLabel = isSimpleProduct
                    ? "Standard Item"
                    : unlockModalComboKey.split(",").join(" / ");
                return (
                    <dialog className="modal modal-open modal-middle z-50" aria-modal="true">
                        <div className="modal-box max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 space-y-4 text-left">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                                    <Unlock size={18} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900">
                                        Unlock Replacement Purchase Price?
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {selectedProduct?.name} ({variantLabel})
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-slate-900 font-semibold">
                                    <AlertCircle size={14} className="text-amber-600 shrink-0" />
                                    <span>Past Paid Cost: ৳{unlockMetrics.prevUnitPrice.toLocaleString()}/pc</span>
                                </div>
                                <p className="text-[11px] text-slate-600 leading-relaxed">
                                    Unlocking lets you enter a new price from the supplier. Only the <strong>difference</strong> against the past paid price will be applied as an <strong>Extra Cost</strong> (if higher) or <strong>Profit / Credit</strong> (if lower).
                                </p>
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setUnlockModalComboKey(null)}
                                    className="btn btn-sm h-9 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const key = unlockModalComboKey;
                                        setUnlockedPriceRows((prev) => ({ ...prev, [key]: true }));
                                        setRowPrices((prev) => ({
                                            ...prev,
                                            [key]: prev[key] !== undefined && prev[key] !== ""
                                                ? prev[key]
                                                : String(unlockMetrics.prevUnitPrice),
                                        }));
                                        setUnlockModalComboKey(null);
                                    }}
                                    className="btn btn-sm h-9 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white border-none font-semibold gap-1.5 cursor-pointer"
                                >
                                    <Unlock size={14} />
                                    <span>Unlock Price</span>
                                </button>
                            </div>
                        </div>
                        <div
                            className="modal-backdrop bg-slate-900/40"
                            onClick={() => setUnlockModalComboKey(null)}
                        />
                    </dialog>
                );
            })()}
        </div>
    );
};

const NewPurchase = () => (
    <Suspense fallback={null}>
        <NewPurchaseContent />
    </Suspense>
);

export default NewPurchase;
