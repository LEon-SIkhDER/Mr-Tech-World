'use client'
import { useQuery } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { useSession } from '@/app/lib/auth-client';
import { ArrowLeft, Check, ChevronDown, Plus, RefreshCw, RotateCcw, Save, Scan, Search, Smartphone, Barcode, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import showSwal from '@/utils/showSwal';
import { getDhakaDateStr } from '@/utils/dhakaDate';
import AddSupplier from '../supplier/AddSupplier';
import SettleSupplierReturnModal from '@/Components/Modals/SettleSupplierReturnModal';

const NewPurchaseContent = () => {
    // -------------------------------------------------------------
    // Live Pricing, Costs & Payment State
    // -------------------------------------------------------------
    const [shippingCost, setShippingCost] = useState(0);
    const [extraCost, setExtraCost] = useState(0);
    const [includeShippingInTotal, setIncludeShippingInTotal] = useState(false);
    const [includeExtraInTotal, setIncludeExtraInTotal] = useState(false);
    const [rowPrices, setRowPrices] = useState({});       // { [comboKey]: price }
    const [rowQuantities, setRowQuantities] = useState({}); // { [comboKey]: qty }
    const [paidAmount, setPaidAmount] = useState("");      // user-entered paid amount
    const [paymentMethod, setPaymentMethod] = useState("Cash");
    const [paymentNote, setPaymentNote] = useState("");

    const router = useRouter();
    const { data: session } = useSession();
    const searchParams = useSearchParams();
    const urlProductId = searchParams.get("productId");
    const appliedUrlProductIdRef = useRef(null);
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

    // Fetch pending damaged supplier returns when BOTH Target Product & Supplier are selected
    const { data: pendingReturnData, refetch: refetchPendingReturns } = useQuery({
        queryKey: ["pending-returns-by-product", selectedProduct?._id || "", selectedSupplierId || ""],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/returns/pending-by-product", {
                params: {
                    productId: selectedProduct._id,
                    supplierId: selectedSupplierId,
                },
            });
            return data;
        },
        enabled: Boolean(selectedProduct?._id && selectedSupplierId),
    });

    // Map pending supplier return info by variant combination key / title
    const pendingByComboMap = useMemo(() => {
        const map = new Map();
        for (const v of pendingReturnData?.variants || []) {
            if (v.comboKey) map.set(v.comboKey.toLowerCase(), v);
            if (v.variantTitle) map.set(v.variantTitle.toLowerCase(), v);
            if (isSimpleProduct) map.set("standard", v);
        }
        return map;
    }, [pendingReturnData, isSimpleProduct]);

    const getEffectiveRowPrice = (comboKey) => {
        if (rowPrices[comboKey] !== undefined) return rowPrices[comboKey];
        const pendingInfo =
            pendingByComboMap.get(comboKey.toLowerCase()) ||
            pendingByComboMap.get(comboKey.split(",").join(" / ").toLowerCase());
        if (pendingInfo && Number(pendingInfo.prevPurchasePrice) > 0) {
            return String(pendingInfo.prevPurchasePrice);
        }
        return "";
    };

    // Live Subtotal (sum of purchasePrice * quantity across all combinations)
    const subtotal = combinations.reduce((sum, combo) => {
        const key = combo.join(",");
        const price = Number(getEffectiveRowPrice(key)) || 0;
        const qty = hasIMEI
            ? (IMEIs.find(obj => obj[key])?.[key]?.length || 0)
            : (Number(rowQuantities[key]) || 0);
        return sum + (price * qty);
    }, 0);

    // Grand Total (Goods + optionally included Shipping & Extra Cost)
    const effectiveShippingInTotal = includeShippingInTotal ? (Number(shippingCost) || 0) : 0;
    const effectiveExtraInTotal = includeExtraInTotal ? (Number(extraCost) || 0) : 0;
    const grandTotal = subtotal + effectiveShippingInTotal + effectiveExtraInTotal;
    const totalEnteredUnits = combinations.reduce((sum, combo) => {
        const key = combo.join(",");
        const qty = hasIMEI
            ? (IMEIs.find(obj => obj[key])?.[key]?.length || 0)
            : (Number(rowQuantities[key]) || 0);
        return sum + qty;
    }, 0);
    const totalExtraFeesForProfit = Math.round(Math.max(0, (Number(shippingCost) || 0) + (Number(extraCost) || 0)));

    // Live Paid & Due Calculation
    const currentPaid = paidAmount === "" ? 0 : (Number(paidAmount) || 0);
    const dueAmount = Math.max(0, grandTotal - currentPaid);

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
        setRowQuantities({});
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

    const handleClearProduct = () => {
        setSelectedProduct(null);
        setSearchQuery("");
        setVariantAttributes([]);
        setCombinations([]);
        setIMEIs([]);
        setRowPrices({});
        setRowQuantities({});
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
        setRowQuantities(prev => {
            const copy = { ...prev };
            delete copy[key];
            return copy;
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
        setRowQuantities({});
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

        if (paidAmount === "" || paidAmount === null || paidAmount === undefined) {
            toast.error("Paid amount is required and cannot be empty! (Enter 0 if unpaid)");
            return;
        }

        if (Number(paidAmount) < 0) {
            toast.error("Paid amount cannot be negative!");
            return;
        }

        if (Number(paidAmount) > grandTotal) {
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

        const variants = [];
        for (let index = 0; index < combinations.length; index++) {
            const combination = combinations[index];
            const comboKey = combination.join(",");
            const attributes = isSimpleProduct
                ? []
                : combination.map((val, i) => ({
                    name: activeVariants[i]?.name || `Option ${i + 1}`,
                    value: val
                }));

            const rowNum = index + 1;
            const title = isSimpleProduct ? "Standard Item" : combination.join(" / ");

            const rawBarcode = (formData[`barcode${rowNum}`] || "").trim();
            if (!rawBarcode) {
                toast.error(`Barcode is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawPurchasePrice = rowPrices[comboKey] !== undefined && rowPrices[comboKey] !== ""
                ? rowPrices[comboKey]
                : formData[`purchasePrice${rowNum}`];
            if (rawPurchasePrice === undefined || rawPurchasePrice === "" || isNaN(Number(rawPurchasePrice)) || Number(rawPurchasePrice) < 0) {
                toast.error(`Purchase Price is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawRetailPrice = formData[`retailPrice${rowNum}`];
            if (rawRetailPrice === undefined || rawRetailPrice === "" || isNaN(Number(rawRetailPrice)) || Number(rawRetailPrice) < 0) {
                toast.error(`Retail Price is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const rawMrp = formData[`mrp${rowNum}`];
            if (rawMrp === undefined || rawMrp === "" || isNaN(Number(rawMrp)) || Number(rawMrp) < 0) {
                toast.error(`MRP is required for ${title} (Row ${rowNum})!`);
                return;
            }

            const imeiList = IMEIs.find(obj => obj[comboKey])?.[comboKey] || [];
            let quantity = 0;

            if (hasIMEI) {
                if (imeiList.length === 0) {
                    toast.error(`Please add at least one IMEI for ${title} (Row ${rowNum})!`);
                    return;
                }
                quantity = imeiList.length;
            } else {
                const rawQty = rowQuantities[comboKey] !== undefined && rowQuantities[comboKey] !== ""
                    ? rowQuantities[comboKey]
                    : formData[`quantity${rowNum}`];
                if (rawQty === undefined || rawQty === "" || isNaN(Number(rawQty)) || Number(rawQty) <= 0) {
                    toast.error(`Quantity must be at least 1 for ${title} (Row ${rowNum})!`);
                    return;
                }
                quantity = Number(rawQty);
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
                                <select required name="supplierId" value={selectedSupplierId} onChange={(e) => setSelectedSupplierId(e.target.value)} className="select w-full border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm">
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

                        <div className="flex gap-2">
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

                    {/* Pending Damaged Supplier Return Alert Banner */}
                    {Number(pendingReturnData?.totalPendingUnits) > 0 && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-950">
                            <div className="flex items-start sm:items-center gap-2">
                                <RotateCcw size={15} className="text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                                <span>
                                    <strong>{pendingReturnData.totalPendingUnits}</strong> damaged{" "}
                                    {pendingReturnData.totalPendingUnits === 1 ? "unit is" : "units are"} pending return to this supplier for{" "}
                                    <strong>{selectedProduct?.name}</strong>. Matching variant row(s) are highlighted in amber with previous purchase price auto-filled.
                                </span>
                            </div>
                            {Array.isArray(pendingReturnData?.records) && pendingReturnData.records.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSettlePendingTarget(pendingReturnData.records)}
                                    className="btn btn-xs h-7 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none font-bold gap-1 shrink-0 cursor-pointer"
                                >
                                    <RotateCcw size={11} />
                                    Settle Return ({pendingReturnData.totalPendingUnits})
                                </button>
                            )}
                        </div>
                    )}

                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr className="text-xs text-slate-600 uppercase tracking-wide border-b border-slate-200 *:px-3">
                                    <th>S/N</th>
                                    <th>Variant Combination</th>
                                    <th>Barcode <span className="text-rose-500">*</span></th>
                                    <th>Purchase Price <span className="text-rose-500">*</span></th>
                                    <th>Retail Price <span className="text-rose-500">*</span></th>
                                    <th>MRP <span className="text-rose-500">*</span></th>
                                    <th>QTY <span className="text-rose-500">*</span></th>
                                    {hasIMEI && <th>IMEI <span className="text-rose-500">*</span></th>}
                                    <th className="text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingVariants ? (
                                    <tr>
                                        <td colSpan={hasIMEI ? 9 : 8} className="text-center py-8 text-slate-500">
                                            <span className="loading loading-spinner loading-md text-blue-600"></span>
                                            <p className="text-xs text-slate-400 mt-2">Fetching variant combinations for {selectedProduct?.name}...</p>
                                        </td>
                                    </tr>
                                ) : combinations.length === 0 ? (
                                    <tr>
                                        <td colSpan={hasIMEI ? 9 : 8} className="text-center py-6 text-xs text-slate-400">
                                            {selectedProduct
                                                ? "This product has no variant combinations defined in the catalog."
                                                : "Please select a target catalog product above to load combinations."}
                                        </td>
                                    </tr>
                                ) : (
                                    combinations.map((combination, index) => {
                                        const comboKey = combination.join(",");
                                        const IMEI = IMEIs.find(obj => obj[comboKey])?.[comboKey] || [];
                                        const pendingInfo =
                                            pendingByComboMap.get(comboKey.toLowerCase()) ||
                                            pendingByComboMap.get(combination.join(" / ").toLowerCase()) ||
                                            null;
                                        const hasPendingReturn = Boolean(pendingInfo && pendingInfo.pendingQty > 0);
                                        const effectivePriceValue = getEffectiveRowPrice(comboKey);

                                        return (
                                            <tr
                                                key={comboKey}
                                                className={`*:px-3 border-b transition-colors ${
                                                    hasPendingReturn
                                                        ? "bg-amber-50/85 hover:bg-amber-100/70 border-amber-200 border-l-4 border-l-amber-500"
                                                        : "hover:bg-slate-50 border-slate-100"
                                                }`}
                                            >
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
                                                            <div className="space-y-1">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/80 text-amber-950 border border-amber-400">
                                                                        <RotateCcw size={10} />
                                                                        {pendingInfo.pendingQty} Pending Supplier Return
                                                                    </span>
                                                                    {Array.isArray(pendingInfo.records) && pendingInfo.records.length > 0 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSettlePendingTarget(pendingInfo.records)}
                                                                            className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                                                                        >
                                                                            Return Now
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {Array.isArray(pendingInfo.pendingImeis) && pendingInfo.pendingImeis.length > 0 ? (
                                                                    <div className="flex flex-wrap gap-1">
                                                                        {pendingInfo.pendingImeis.map((im, i) => (
                                                                            <span key={im.imei1 || i} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-amber-300 font-mono text-[10px] text-amber-900">
                                                                                <Smartphone size={9} /> {im.imei1}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : pendingInfo.barcode ? (
                                                                    <div className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-900">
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
                                                        required
                                                        name={`barcode${index + 1}`}
                                                        defaultValue={pendingInfo?.barcode || ""}
                                                        type="text"
                                                        placeholder="Scan or enter barcode"
                                                        className="input input-sm input-bordered border-slate-300 bg-white w-44 text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        required
                                                        name={`purchasePrice${index + 1}`}
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        value={effectivePriceValue}
                                                        onChange={(e) => setRowPrices(prev => ({ ...prev, [comboKey]: e.target.value }))}
                                                        className={`input input-sm input-bordered w-32 text-slate-800 focus:border-blue-400 focus:outline-none ${
                                                            hasPendingReturn ? "bg-white border-amber-400 font-bold" : "border-slate-300"
                                                        }`}
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        key={`ret-${comboKey}-${pendingInfo?.retailPrice || "std"}`}
                                                        required
                                                        name={`retailPrice${index + 1}`}
                                                        defaultValue={pendingInfo?.retailPrice > 0 ? pendingInfo.retailPrice : ""}
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        className="input input-sm input-bordered border-slate-300 bg-white w-32 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        key={`mrp-${comboKey}-${pendingInfo?.mrp || "std"}`}
                                                        required
                                                        name={`mrp${index + 1}`}
                                                        defaultValue={pendingInfo?.mrp > 0 ? pendingInfo.mrp : ""}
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
                                                            required
                                                            key="manual-qty"
                                                            name={`quantity${index + 1}`}
                                                            value={rowQuantities[combination.join(",")] ?? ""}
                                                            onChange={(e) => setRowQuantities(prev => ({ ...prev, [combination.join(",")]: e.target.value }))}
                                                            type="number"
                                                            min="1"
                                                            placeholder="0"
                                                            className="input input-sm input-bordered w-20 border-slate-300 text-slate-800 focus:border-blue-400 focus:outline-none"
                                                        />
                                                    )}
                                                </td>
                                                {hasIMEI && (
                                                    <td>
                                                        <button onClick={() => openModal(combination)} type="button" className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none font-medium text-sm">
                                                            Add IMEIs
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
                                            required
                                            name="paidAmount"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            placeholder="0.00"
                                            value={paidAmount}
                                            onChange={(e) => setPaidAmount(e.target.value)}
                                            className="w-full input pl-8 border-slate-300 focus:border-blue-400 focus:outline-none text-slate-900 text-sm font-bold"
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
                                <span className="text-xl font-black ">৳{grandTotal.toLocaleString()}</span>
                            </div>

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
        </div>
    );
};

const NewPurchase = () => (
    <Suspense fallback={null}>
        <NewPurchaseContent />
    </Suspense>
);

export default NewPurchase;
