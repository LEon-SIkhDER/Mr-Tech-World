'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { authClient, useSession } from '@/app/lib/auth-client';
import { normalizeRole } from '@/app/lib/rbac';
import { ArrowRight, BangladeshiTaka, Barcode, Check, ChevronLeft, ChevronRight, Layers, Minus, Package, PauseCircle, Phone, Plus, Scan, Search, ShoppingCart, Trash, User, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Products from './Products';
import HeldOrdersModal from './HeldOrdersModal';
import SaleInvoicePreviewModal from '@/Components/Modals/SaleInvoicePreviewModal';
import toast from 'react-hot-toast';
import Image from 'next/image';
import customizeImageWidth from '@/app/lib/customizeImageWidth';

const PAGE_LIMIT_OPTIONS = [10, 15, 20, 30, 50];
const DEFAULT_PAGE_LIMIT = 15;
const HELD_ORDERS_STORAGE_KEY = 'pos_held_orders';

const Pos = () => {
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const { data: categoriesName, refetch } = useQuery({
        queryKey: ["categoriesName"],
        queryFn: async () => {
            const { data: result } = await axiosInstance.get("/categories/names");
            return result;
        }
    });

    const { data: retailersList = [] } = useQuery({
        queryKey: ["retailers-names"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/retailers/names");
            return Array.isArray(data) ? data : [];
        }
    });

    // * filter related code 
    const [selectedCategory, setSelectedCategory] = useState("")
    console.log(selectedCategory);
    const [search, setSearch] = useState("")
    const timeOutId = useRef()
    const handleSearch = (e) => {
        const value = e.target.value
        clearTimeout(timeOutId.current)
        timeOutId.current = setTimeout(() => {
            setSearch(value)
        }, 500);
    }
    // * pagination
    const [currentPage, setCurrentPage] = useState(1)
    const [limit, setLimit] = useState(DEFAULT_PAGE_LIMIT)
    const skip = (currentPage * limit) - limit


    // * product related code

    const { data: productsData, isLoading: isProductsLoading } = useQuery({
        queryKey: ["products-for-pos", search, selectedCategory, currentPage, limit],
        queryFn: async () => {
            const { data: result } = await axiosInstance.get(`/products/pos?search=${search}&category=${selectedCategory}&limit=${limit}&skip=${skip}`);
            return result
        }
    })
    const products = productsData?.products || []
    const totalProductCounts = productsData?.totalProductCounts || 0
    console.log()
    // * sale price type 
    const [priceType, setPriceType] = useState("mrp")
    // * pagination
    const totalPages = Math.ceil((totalProductCounts || 0) / limit) || 1
    const endIndex = limit * currentPage > totalProductCounts ? totalProductCounts : limit * currentPage
    const startIndex = totalProductCounts === 0 ? 0 : (limit * currentPage) - limit + 1
    console.log(startIndex)
    console.log(priceType)

    // ? right section ============================================================== 
    // * customer details
    const [customerName, setCustomerName] = useState("Walk-In Customer");
    const [customerPhone, setCustomerPhone] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [completedSale, setCompletedSale] = useState(null);

    // * retailer autocomplete state (active only in Retail price mode)
    const [isRetailerSuggestOpen, setIsRetailerSuggestOpen] = useState(false);
    const [highlightedRetailerIdx, setHighlightedRetailerIdx] = useState(-1);
    const retailerBoxRef = useRef(null);
    const customerNameInputRef = useRef(null);

    const isRetailMode = priceType === "retailPrice";
    const trimmedCustomerName = useMemo(
        () => customerName.trim().replace(/\s+/g, " "),
        [customerName]
    );

    const matchedRetailer = useMemo(() => {
        if (!isRetailMode || !trimmedCustomerName) return null;
        const lower = trimmedCustomerName.toLowerCase();
        return retailersList.find((r) => String(r?.name || "").trim().toLowerCase() === lower) || null;
    }, [isRetailMode, trimmedCustomerName, retailersList]);

    const filteredRetailerSuggestions = useMemo(() => {
        if (!isRetailMode) return [];
        const q = trimmedCustomerName.toLowerCase();
        if (!q) return retailersList;
        return retailersList.filter(
            (r) =>
                String(r?.name || "").toLowerCase().includes(q) ||
                String(r?.phone || "").toLowerCase().includes(q)
        );
    }, [isRetailMode, trimmedCustomerName, retailersList]);

    useEffect(() => {
        if (!isRetailerSuggestOpen) return undefined;
        const handleOutsideClick = (event) => {
            if (retailerBoxRef.current && !retailerBoxRef.current.contains(event.target)) {
                setIsRetailerSuggestOpen(false);
                setHighlightedRetailerIdx(-1);
            }
        };
        document.addEventListener("mousedown", handleOutsideClick);
        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, [isRetailerSuggestOpen]);

    const handleSelectRetailer = (retailer) => {
        if (!retailer) return;
        setCustomerName(retailer.name || "");
        if (!customerPhone.trim() && retailer.phone) {
            setCustomerPhone(retailer.phone);
        }
        setIsRetailerSuggestOpen(false);
        setHighlightedRetailerIdx(-1);
    };

    const handleCustomerNameKeyDown = (e) => {
        if (!isRetailMode) return;
        if (e.key === "Escape") {
            setIsRetailerSuggestOpen(false);
            setHighlightedRetailerIdx(-1);
            return;
        }
        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!isRetailerSuggestOpen) setIsRetailerSuggestOpen(true);
            if (filteredRetailerSuggestions.length > 0) {
                setHighlightedRetailerIdx((prev) =>
                    prev < filteredRetailerSuggestions.length - 1 ? prev + 1 : 0
                );
            }
            return;
        }
        if (e.key === "ArrowUp") {
            e.preventDefault();
            if (filteredRetailerSuggestions.length > 0) {
                setHighlightedRetailerIdx((prev) =>
                    prev > 0 ? prev - 1 : filteredRetailerSuggestions.length - 1
                );
            }
            return;
        }
        if (e.key === "Enter" && isRetailerSuggestOpen && highlightedRetailerIdx >= 0) {
            const picked = filteredRetailerSuggestions[highlightedRetailerIdx];
            if (picked) {
                e.preventDefault();
                handleSelectRetailer(picked);
            }
        }
    };

    // * discount type code 
    const [discountType, setDiscountType] = useState("flat")
    // * cart related code ===================================================
    const [cart, setCart] = useState([])
    console.log(cart);

    // * Held orders state (persisted in localStorage)
    const [heldOrders, setHeldOrders] = useState([]);
    const [isHeldOrdersOpen, setIsHeldOrdersOpen] = useState(false);
    const [resumingOrderId, setResumingOrderId] = useState(null);
    const [resumeErrorState, setResumeErrorState] = useState(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                const saved = localStorage.getItem(HELD_ORDERS_STORAGE_KEY);
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed)) {
                        setHeldOrders(parsed);
                    }
                }
            } catch (error) {
                console.error("Failed to load held orders from localStorage:", error);
            }
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    // * IMEI Modal states & auto-focus
    const [imeiModalItem, setImeiModalItem] = useState(null);
    const [modalImeiInput, setModalImeiInput] = useState('');
    const modalImeiInputRef = useRef(null);
    const barcodeInputRef = useRef(null);

    useEffect(() => {
        if (imeiModalItem) {
            const timer = setTimeout(() => {
                modalImeiInputRef.current?.focus();
            }, 120);
            return () => clearTimeout(timer);
        }
    }, [imeiModalItem]);

    //  handle barcode
    const handleBarcode = async (e) => {
        const key = e.key
        if (key !== "Enter") return
        const value = e.target.value
        if (!value) return

        if (key === "Enter") {
            try {
                const { data } = await axiosInstance.get(`/product/scan/barcode/${value}?priceType=${priceType}`)
                if (!data || !data.itemKey) {
                    throw new Error("Product not found")
                }
                if (data.maxStock <= 0) {
                    throw new Error(`"${data.name} is out of stock!"`)
                }
                e.target.value = ""

                const scannedUnitPrice = priceType === 'retailPrice'
                    ? (Number(data.retailPrice) || Number(data.unitPrice) || 0)
                    : (Number(data.mrp) || Number(data.retailPrice) || Number(data.unitPrice) || 0);

                const scannedItem = {
                    ...data,
                    variantId: data.variantId || '',
                    priceType,
                    unitPrice: scannedUnitPrice,
                    total: scannedUnitPrice
                };

                let toastMessage = "";
                let isError = false;
                setCart((prevCart) => {
                    const currentCart = Array.isArray(prevCart) ? prevCart : [];
                    const existingIndex = currentCart.findIndex((item) => item.itemKey === data.itemKey);
                    if (existingIndex > -1) {
                        const existingItem = currentCart[existingIndex];
                        if (existingItem.quantity >= data.maxStock) {
                            toastMessage = `Cannot add more than ${data.maxStock} units available in stock!`;
                            isError = true;
                            return currentCart;
                        }
                        const newQty = existingItem.quantity + 1;
                        const updated = [...currentCart];
                        updated[existingIndex] = {
                            ...existingItem,
                            quantity: newQty,
                            total: newQty * existingItem.unitPrice
                        };
                        // toastMessage = `Updated ${data.name} quantity to ${newQty}`;
                        return updated;
                    }
                    // New item added to cart
                    // toastMessage = `Added ${data.name} to cart`;
                    return [scannedItem, ...currentCart];
                });
                // Trigger toast cleanly outside render
                setTimeout(() => {
                    if (toastMessage) {
                        isError ? toast.error(toastMessage) : toast.success(toastMessage);
                    }
                }, 0);

            } catch (error) {
                toast.error(error.response?.data?.message || error.message || "Something went wrong")
                e.target.select?.()
            }
            // console.log(data)
        }
    }
    // Remove single item from cart
    const removeItemFromCart = (itemKey) => {
        setCart((prevCart) => prevCart.filter((item) => item.itemKey !== itemKey));
    };

    // Cart item quantity increment / decrement (+1 / -1)
    const updateQuantity = (itemKey, delta) => {
        let errorMessage = '';

        setCart((prevCart) =>
            prevCart
                .map((item) => {
                    if (item.itemKey !== itemKey) return item;

                    const newQty = item.quantity + delta;

                    // 1. If quantity reaches 0, remove item from cart
                    if (newQty <= 0) return null;

                    // 2. Prevent exceeding available stock when clicking (+)
                    if (delta > 0 && newQty > item.maxStock) {
                        errorMessage = `Cannot add more than ${item.maxStock} units in stock!`;
                        return item; // Keep current quantity
                    }

                    // 3. Update quantity, recalculate line total, and sync IMEIs
                    return {
                        ...item,
                        quantity: newQty,
                        total: newQty * item.unitPrice,
                        selectedImeis: (item.selectedImeis || []).slice(0, newQty)
                    };
                })
                .filter(Boolean) // Cleans out null items (removed when qty reaches 0)
        );

        if (errorMessage) {
            setTimeout(() => toast.error(errorMessage), 0);
        }
    };

    // Helper functions for IMEI comparison and formatting
    const getImeiKey = (item) => {
        if (!item) return '';
        if (typeof item === 'object') return (item.imei1 || item.imei || '').trim().toLowerCase();
        return String(item).trim().toLowerCase();
    };

    const getImeiDisplayText = (item) => {
        if (!item) return '';
        if (typeof item === 'object') {
            const im1 = item.imei1 || item.imei || '';
            const im2 = item.imei2 || '';
            return im2 ? `${im1} / ${im2}` : im1;
        }
        return String(item);
    };

    // Assign IMEI to cart item & sync modal state
    const handleAssignImei = (imeiToAssign) => {
        if (!imeiModalItem) return false;

        const current = [...(imeiModalItem.selectedImeis || [])];
        const assignKey = getImeiKey(imeiToAssign);

        if (current.some((i) => getImeiKey(i) === assignKey)) {
            toast.error(`IMEI "${getImeiDisplayText(imeiToAssign)}" is already assigned!`);
            return false;
        }

        if (current.length >= imeiModalItem.quantity) {
            toast.error(`All ${imeiModalItem.quantity} unit(s) are already assigned! Increase cart quantity if selling more.`);
            return false;
        }

        const updated = [...current, imeiToAssign];
        setCart((prev) =>
            prev.map((item) => (item.itemKey === imeiModalItem.itemKey ? { ...item, selectedImeis: updated } : item))
        );
        setImeiModalItem((prev) => ({ ...prev, selectedImeis: updated }));
        return true;
    };

    // Remove IMEI from cart item & sync modal state
    const handleRemoveAssignedImei = (imeiToRemove) => {
        if (!imeiModalItem) return;

        const removeKey = getImeiKey(imeiToRemove);
        const updated = (imeiModalItem.selectedImeis || []).filter((i) => getImeiKey(i) !== removeKey);

        setCart((prev) =>
            prev.map((item) => (item.itemKey === imeiModalItem.itemKey ? { ...item, selectedImeis: updated } : item))
        );
        setImeiModalItem((prev) => ({ ...prev, selectedImeis: updated }));
    };

    // Handle scan or manual typing in IMEI modal input
    const handleModalImeiScan = (e) => {
        e.preventDefault();
        const code = modalImeiInput.trim();
        if (!code) return;

        const available = Array.isArray(imeiModalItem?.availableImeis) ? imeiModalItem.availableImeis : [];

        const matched = available.find((i) => {
            if (typeof i === 'object' && i !== null) {
                return (
                    (i.imei1 && i.imei1.toLowerCase() === code.toLowerCase()) ||
                    (i.imei2 && i.imei2.toLowerCase() === code.toLowerCase())
                );
            }
            return String(i).toLowerCase() === code.toLowerCase();
        });

        if (matched) {
            const assigned = handleAssignImei(matched);
            if (assigned) {
                setModalImeiInput('');
            } else {
                modalImeiInputRef.current?.select();
            }
        } else {
            toast.error(`IMEI "${code}" does not exist in stock for this product!`);
            modalImeiInputRef.current?.select();
        }
    };

    // Toggle individual cart item between Retail Price and MRP
    const toggleItemPriceType = (itemKey) => {
        setCart((prev) =>
            prev.map((item) => {
                if (item.itemKey !== itemKey) return item;
                const newType = item.priceType === 'mrp' ? 'retailPrice' : 'mrp';
                const newUnitPrice = newType === 'mrp'
                    ? (item.mrp || item.retailPrice || item.unitPrice)
                    : (item.retailPrice || item.mrp || item.unitPrice);
                return {
                    ...item,
                    priceType: newType,
                    unitPrice: newUnitPrice,
                    total: newUnitPrice * item.quantity
                };
            })
        );
    };

    // Switch invoice-level price type and update prices for all items in current sale
    const handleInvoicePriceTypeChange = (newType) => {
        setPriceType(newType);
        if (newType === 'retailPrice') {
            if (customerName.trim().toLowerCase() === 'walk-in customer') {
                setCustomerName('');
            }
        } else {
            setIsRetailerSuggestOpen(false);
            setHighlightedRetailerIdx(-1);
            if (!customerName.trim()) {
                setCustomerName('Walk-In Customer');
            }
        }
        setCart((prevCart) =>
            (prevCart || []).map((item) => {
                const newUnitPrice = newType === 'retailPrice'
                    ? (Number(item.retailPrice) || Number(item.unitPrice) || 0)
                    : (Number(item.mrp) || Number(item.retailPrice) || Number(item.unitPrice) || 0);
                return {
                    ...item,
                    priceType: newType,
                    unitPrice: newUnitPrice,
                    total: newUnitPrice * (Number(item.quantity) || 1)
                };
            })
        );
    };
    // * DISCOUNT & TOTALS RELATED CODE
    const [discountValue, setDiscountValue] = useState(0);
    const [deliveryFee, setDeliveryFee] = useState(0);

    const subtotal = useMemo(() => {
        return cart.reduce((acc, item) => acc + (Number(item.total) || 0), 0);
    }, [cart]);

    const totalCartItems = useMemo(() => {
        return cart.reduce((acc, item) => acc + (Number(item.quantity) || 0), 0);
    }, [cart]);

    // Calculate discount amount based on flat (৳) or percent (%)
    const discountAmount = useMemo(() => {
        if (!discountValue || discountValue <= 0) return 0;
        if (discountType === 'percent') {
            const pct = Math.min(100, Number(discountValue));
            return (subtotal * pct) / 100;
        }
        return Math.min(Number(discountValue), subtotal);
    }, [subtotal, discountType, discountValue]);

    // Handle discount typing & validation
    const handleDiscount = (e) => {
        const raw = e.target.value;
        if (raw === '') {
            setDiscountValue(0);
            return;
        }
        const val = Number(raw) || 0;
        if (val < 0) {
            setDiscountValue(0);
            return;
        }
        const maxLimit = discountType === 'percent' ? 100 : subtotal;

        if (val > maxLimit) {
            toast.error(discountType === 'percent' ? 'Discount cannot exceed 100%!' : 'Discount cannot exceed subtotal!');
            setDiscountValue(raw.slice(0, -1) ? Number(raw.slice(0, -1)) : 0);
        } else {
            setDiscountValue(val);
        }
    };

    const handleDeliveryFee = (e) => {
        const val = Number(e.target.value) || 0;
        if (val < 0) {
            setDeliveryFee(0);
            return;
        }
        setDeliveryFee(val);
    };

    const totalPayable = useMemo(() => {
        const total = subtotal - discountAmount + Number(deliveryFee || 0);
        return Math.max(0, Math.round(total));
    }, [subtotal, discountAmount, deliveryFee]);

    // * Payment, Received & Due calculations
    const [paymentMethod, setPaymentMethod] = useState('Cash');
    const [paidAmount, setPaidAmount] = useState('');

    const handlePaidAmount = (e) => {
        const raw = e.target.value;
        if (raw === '') {
            setPaidAmount('');
            return;
        }
        const num = Number(raw) || 0;
        if (num < 0) {
            setPaidAmount('');
            return;
        }
        if (num > totalPayable) {
            toast.error("Received amount cannot exceed total payable!");
            setPaidAmount(raw.slice(0, -1));
            return;
        }
        setPaidAmount(raw);
    };

    // When customer pays less than totalPayable -> Due (বাকি)
    const dueAmount = useMemo(() => {
        if (paidAmount === '' || paidAmount === null) return 0;
        const tendered = Number(paidAmount);
        if (isNaN(tendered) || tendered >= totalPayable) return 0;
        return Math.max(0, totalPayable - tendered);
    }, [paidAmount, totalPayable]);

    // When customer pays extra cash -> Change Due (ফেরত)
    const changeDue = useMemo(() => {
        const tendered = Number(paidAmount) || 0;
        if (tendered <= totalPayable) return 0;
        return tendered - totalPayable;
    }, [paidAmount, totalPayable]);

    // * Hold Current Order (saves all right-section data to state & localStorage)
    const handleHoldOrder = () => {
        if (!cart || cart.length === 0) return;

        const heldOrder = {
            id: `HOLD-${Date.now()}`,
            heldAt: new Date().toISOString(),
            customerName: customerName.trim() || (priceType === 'retailPrice' ? '' : 'Walk-In Customer'),
            customerPhone: customerPhone.trim() || '',
            priceType,
            cart,
            totalCartItems,
            subtotal,
            discountType,
            discountValue: Number(discountValue) || 0,
            discountAmount,
            deliveryFee: Number(deliveryFee) || 0,
            totalPayable,
            paymentMethod,
            paidAmount
        };

        const updatedHeldOrders = [heldOrder, ...heldOrders];
        try {
            localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(updatedHeldOrders));
        } catch (error) {
            console.error("Failed to save held order to localStorage:", error);
            toast.error("Failed to save held order to local storage");
            return;
        }
        setHeldOrders(updatedHeldOrders);

        // Clear right POS section for the next customer
        setCart([]);
        setImeiModalItem(null);
        setPaidAmount('');
        setDiscountType('flat');
        setDiscountValue(0);
        setDeliveryFee(0);
        setCustomerName("Walk-In Customer");
        setCustomerPhone("");
        setPriceType("mrp");
        setIsRetailerSuggestOpen(false);
        setHighlightedRetailerIdx(-1);
        setPaymentMethod('Cash');

        toast.success("Order placed on hold");
    };

    const hasCurrentSaleValues =
        cart.length > 0 ||
        customerName !== "Walk-In Customer" ||
        customerPhone !== "" ||
        priceType !== "mrp" ||
        discountType !== "flat" ||
        Number(discountValue) > 0 ||
        Number(deliveryFee) > 0 ||
        paymentMethod !== "Cash" ||
        paidAmount !== "";

    const resetCurrentSale = () => {
        setCart([]);
        setImeiModalItem(null);
        setModalImeiInput('');
        setPaidAmount('');
        setDiscountType('flat');
        setDiscountValue(0);
        setDeliveryFee(0);
        setCustomerName("Walk-In Customer");
        setCustomerPhone("");
        setPriceType("mrp");
        setIsRetailerSuggestOpen(false);
        setHighlightedRetailerIdx(-1);
        setPaymentMethod('Cash');
        if (barcodeInputRef.current) {
            barcodeInputRef.current.value = '';
        }
    };

    const handleClearCurrentSale = () => {
        if (isSubmitting || !hasCurrentSaleValues) return;

        resetCurrentSale();
        toast.success("Current sale cleared");
    };

    // * Remove a single held order from state & localStorage
    const handleRemoveHeldOrder = (orderId) => {
        const updatedHeldOrders = heldOrders.filter((order) => order.id !== orderId);
        try {
            localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(updatedHeldOrders));
        } catch (error) {
            console.error("Failed to remove held order from localStorage:", error);
            toast.error("Failed to update local storage");
            return;
        }
        setHeldOrders(updatedHeldOrders);
        if (resumeErrorState?.orderId === orderId) {
            setResumeErrorState(null);
        }
        toast.success("Held order removed");
    };

    // * Resume a held order back into the current sale (strict live-stock validation)
    const handleResumeHeldOrder = async (order) => {
        if (!order || resumingOrderId) return;

        if (cart.length > 0) {
            toast.error("Please hold or clear the current sale before resuming another order");
            return;
        }

        const items = Array.isArray(order.cart) ? order.cart : [];
        const productIds = [...new Set(items.map((it) => it.productId).filter(Boolean))];

        setResumingOrderId(order.id);
        setResumeErrorState(null);

        try {
            const results = await Promise.allSettled(
                productIds.map((pid) => axiosInstance.get(`/product/${pid}`))
            );

            const liveProductMap = new Map();
            let networkFailure = false;

            results.forEach((res, idx) => {
                const pid = productIds[idx];
                if (res.status === 'fulfilled' && res.value?.data) {
                    liveProductMap.set(pid, res.value.data);
                } else if (res.status === 'rejected' && res.reason?.response?.status !== 404) {
                    networkFailure = true;
                }
            });

            if (networkFailure) {
                setResumeErrorState({
                    orderId: order.id,
                    messages: ["Unable to verify live stock from server. Please check connection and try again."]
                });
                toast.error("Failed to verify live stock");
                return;
            }

            const errors = [];
            const refreshedCart = [];

            for (const item of items) {
                const label = item.variantTitle ? `${item.name} (${item.variantTitle})` : (item.name || "Product");
                const liveProduct = liveProductMap.get(item.productId);

                if (!liveProduct) {
                    errors.push(`"${label}" is no longer available`);
                    continue;
                }

                const variants = Array.isArray(liveProduct.variants) ? liveProduct.variants : [];
                let matchedVariant = null;

                if (item.variantId) {
                    matchedVariant = variants.find(
                        (v) => v.variantId && String(v.variantId) === String(item.variantId)
                    );
                }
                if (!matchedVariant && item.barcode) {
                    matchedVariant = variants.find((v) => v.barcode && v.barcode === item.barcode);
                }
                if (!matchedVariant && item.variantTitle) {
                    matchedVariant = variants.find(
                        (v) => v.title && v.title.toLowerCase() === item.variantTitle.toLowerCase()
                    );
                }
                if (!matchedVariant && variants.length === 1 && !item.variantId) {
                    matchedVariant = variants[0];
                }

                let liveStock = 0;
                if (matchedVariant) {
                    liveStock = Number(matchedVariant.quantity) || 0;
                } else if (variants.length === 0) {
                    liveStock = Number(liveProduct.totalStock ?? liveProduct.quantity) || 0;
                } else {
                    errors.push(`"${label}" variant is no longer available`);
                    continue;
                }

                const neededQty = Number(item.quantity) || 1;
                if (liveStock <= 0) {
                    errors.push(`"${label}" is out of stock`);
                } else if (neededQty > liveStock) {
                    errors.push(`"${label}": only ${liveStock} in stock (held order needs ${neededQty})`);
                }

                const isImeiTracked = Boolean(item.hasImei || liveProduct.hasImei);
                let liveImeis = [];
                if (isImeiTracked) {
                    if (Array.isArray(matchedVariant?.imeis)) {
                        liveImeis = matchedVariant.imeis;
                    } else if (Array.isArray(liveProduct.allImeis)) {
                        const targetTitle = (matchedVariant?.title || item.variantTitle || '').toLowerCase();
                        const targetBarcode = matchedVariant?.barcode || item.barcode || '';
                        liveImeis = liveProduct.allImeis.filter((im) => {
                            if (variants.length <= 1 && !targetTitle && !targetBarcode) return true;
                            const matchTitle = targetTitle && im.variantTitle?.toLowerCase() === targetTitle;
                            const matchBarcode = targetBarcode && im.variantBarcode === targetBarcode;
                            return matchTitle || matchBarcode;
                        });
                    } else if (Array.isArray(liveProduct.imeis)) {
                        liveImeis = liveProduct.imeis;
                    }

                    const validImeiKeys = new Set();
                    liveImeis.forEach((im) => {
                        const k1 = getImeiKey(im);
                        if (k1) validImeiKeys.add(k1);
                        if (typeof im === 'object' && im?.imei2) {
                            validImeiKeys.add(String(im.imei2).trim().toLowerCase());
                        }
                    });

                    const selectedImeis = Array.isArray(item.selectedImeis) ? item.selectedImeis : [];
                    selectedImeis.forEach((sel) => {
                        const selKey = getImeiKey(sel);
                        if (selKey && !validImeiKeys.has(selKey)) {
                            errors.push(`"${label}": assigned IMEI ${getImeiDisplayText(sel)} is no longer in stock`);
                        }
                    });
                }

                refreshedCart.push({
                    ...item,
                    maxStock: liveStock,
                    availableImeis: isImeiTracked ? liveImeis : (item.availableImeis || [])
                });
            }

            if (errors.length > 0) {
                setResumeErrorState({ orderId: order.id, messages: errors });
                toast.error(
                    errors.length === 1
                        ? errors[0]
                        : `Cannot resume order: ${errors.length} stock issue(s) found`
                );
                return;
            }

            const updatedHeldOrders = heldOrders.filter((item) => item.id !== order.id);
            try {
                localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(updatedHeldOrders));
            } catch (error) {
                console.error("Failed to update held orders in localStorage:", error);
                toast.error("Failed to update local storage");
                return;
            }

            const resumedPriceType = order.priceType || 'mrp';
            setHeldOrders(updatedHeldOrders);
            setCart(refreshedCart);
            setCustomerName(order.customerName || (resumedPriceType === 'retailPrice' ? '' : 'Walk-In Customer'));
            setCustomerPhone(order.customerPhone || '');
            setPriceType(resumedPriceType);
            setIsRetailerSuggestOpen(false);
            setHighlightedRetailerIdx(-1);
            setDiscountType(order.discountType || 'flat');
            setDiscountValue(Number(order.discountValue) || 0);
            setDeliveryFee(Number(order.deliveryFee) || 0);
            setPaymentMethod(order.paymentMethod || 'Cash');
            setPaidAmount(order.paidAmount ?? '');
            setIsHeldOrdersOpen(false);
            setResumeErrorState(null);
            toast.success("Held order resumed");
        } finally {
            setResumingOrderId(null);
        }
    };

    // * Complete Sale Handler (Pre-sale validation & data assembly)
    const handleCompleteSale = async () => {
        if (!cart || cart.length === 0) {
            toast.error("Cart is empty! Add products to proceed.");
            return;
        }

        const unassignedImeiItem = cart.find(
            (item) => Boolean(item.hasImei) && (item.selectedImeis?.length || 0) < item.quantity
        );
        if (unassignedImeiItem) {
            toast.error(`Please assign all IMEIs for "${unassignedImeiItem.name}" before completing the sale!`);
            setImeiModalItem(unassignedImeiItem);
            return;
        }

        const finalPaid = paidAmount === '' ? totalPayable : Number(paidAmount);
        const finalDue = Math.max(0, totalPayable - finalPaid);
        const invoicePriceType = priceType || 'mrp';

        if (invoicePriceType === 'retailPrice') {
            if (!trimmedCustomerName || trimmedCustomerName.toLowerCase() === 'walk-in customer') {
                toast.error("Please enter or select a retailer name for Retail sale!");
                customerNameInputRef.current?.focus();
                return;
            }
        }

        // Standardized enterprise Sale Payload with full return & warranty tracking support
        const saleData = {
            customer: {
                name: invoicePriceType === 'retailPrice'
                    ? (matchedRetailer?.name || trimmedCustomerName)
                    : (customerName.trim() || 'Walk-In Customer'),
                phone: customerPhone.trim() || ''
            },
            priceType: invoicePriceType,
            items: cart.map((item) => {
                const itemImeis = (item.selectedImeis || []).map((i) => {
                    if (typeof i === 'object' && i !== null) {
                        return {
                            imei1: (i.imei1 || i.imei || '').trim(),
                            imei2: (i.imei2 || '').trim()
                        };
                    }
                    return { imei1: String(i).trim(), imei2: '' };
                }).filter((i) => Boolean(i.imei1));

                return {
                    productId: item.productId,
                    variantId: item.variantId || '',
                    name: item.name,
                    brand: item.brand || '',
                    model: item.model || '',
                    image: item.image || '',
                    variantTitle: item.variantTitle || '',
                    barcode: item.barcode || '',
                    priceType: invoicePriceType,
                    unitPrice: Number(item.unitPrice) || 0,
                    quantity: Number(item.quantity) || 1,
                    total: Number(item.total) || 0,
                    warranty: Number(item.warranty) || 0,
                    hasImei: Boolean(item.hasImei),
                    imeis: itemImeis,
                    // Return & warranty lifecycle fields
                    returnedQuantity: 0,
                    returnedImeis: [],
                    returnStatus: 'none' // 'none' | 'partial' | 'fully_returned'
                };
            }),
            totalCartItems,
            subtotal,
            discountType,
            discountValue: Number(discountValue) || 0,
            discountAmount,
            deliveryFee: Number(deliveryFee) || 0,
            totalPayable,
            paymentMethod,
            paidAmount: finalPaid,
            dueAmount: finalDue,
            changeDue: finalPaid > totalPayable ? finalPaid - totalPayable : 0,
            paymentStatus: finalDue === 0 ? 'paid' : 'due',

            // Return & order lifecycle management
            orderStatus: 'completed', // 'completed' | 'cancelled'
            returnStatus: 'none',    // 'none' | 'partial' | 'fully_returned'
            refundAmount: 0,         // Accumulated refund amount if items are returned
            returns: [],             // Audit trail of returns [{ returnId, returnDate, items, refundAmount, reason }]

            saleDate: new Date().toISOString()
        };
        const toastId = toast.loading("Processing sale and updating inventory...");
        setIsSubmitting(true);
        try {
            let activeUser = session?.user || null;
            if (!activeUser) {
                try {
                    const { data: freshSession } = await authClient.getSession();
                    activeUser = freshSession?.user || null;
                } catch {
                    activeUser = null;
                }
            }
            if (activeUser) {
                const role = normalizeRole(activeUser.role);
                saleData.soldBy = {
                    id: activeUser.id || null,
                    name: (activeUser.name || activeUser.email || (role === 'admin' ? 'Admin' : 'Staff')).trim(),
                    email: (activeUser.email || '').trim(),
                    role,
                    image: activeUser.image || '',
                };
            }

            if (invoicePriceType === 'retailPrice') {
                const { data: ensureRes } = await axiosInstance.post("/retailers/ensure", {
                    name: trimmedCustomerName,
                    phone: customerPhone.trim() || ''
                });
                if (ensureRes?.retailer?.name) {
                    saleData.customer.name = ensureRes.retailer.name;
                }
            }

            const { data } = await axiosInstance.post("/sale", saleData);
            const serverSale =
                data?.sale && typeof data.sale === "object"
                    ? data.sale
                    : data && typeof data === "object"
                      ? data
                      : {};
            const resolvedId = String(
                serverSale._id || data?._id || serverSale.insertedId || data?.insertedId || ""
            ).trim();
            const resolvedInvoiceNo = String(
                serverSale.invoiceNo || data?.invoiceNo || resolvedId || ""
            ).trim();
            toast.success(
                resolvedInvoiceNo
                    ? `Sale completed! Invoice: ${resolvedInvoiceNo}`
                    : "Sale completed successfully!",
                { id: toastId }
            );
            setCompletedSale({
                ...saleData,
                ...serverSale,
                ...(resolvedId ? { _id: resolvedId } : {}),
                invoiceNo: resolvedInvoiceNo,
            });
            queryClient.invalidateQueries({ queryKey: ["products-for-pos"] });
            queryClient.invalidateQueries({ queryKey: ["sales-report"] });
            queryClient.invalidateQueries({ queryKey: ["retailers-names"] });
            queryClient.invalidateQueries({ queryKey: ["retailers"] });
            queryClient.invalidateQueries({ queryKey: ["retailer-details"] });
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
            // Reset POS for next customer
            setCart([]);
            setPaidAmount('');
            setDiscountValue(0);
            setDeliveryFee(0);
            setCustomerName("Walk-In Customer");
            setCustomerPhone("");
            setPriceType("mrp");
            setIsRetailerSuggestOpen(false);
            setHighlightedRetailerIdx(-1);
        } catch (error) {
            console.error("Sale error:", error);
            toast.error(error.response?.data?.message || error.message || "Failed to complete sale", { id: toastId });
        } finally {
            setIsSubmitting(false);
        }
    };



    return (
        <div className='p-2 h-dvh overflow-hidden flex flex-col'>
            <div className='flex gap-5 flex-1 min-h-0'>
                {/*  */}
                <div className='flex-1 flex flex-col min-h-0'>
                    {/*  header */}
                    <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between shrink-0">
                        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto flex-1">
                            <div className="relative w-full sm:w-72 md:w-80">
                                <input onChange={handleSearch} type="text" placeholder="Scan barcode, IMEI, or search product..." className="input input-sm h-10 w-full pl-10 pr-8 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all" />
                                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            </div>

                            {/* Category Filter Select */}
                            <select onChange={(e) => { setSelectedCategory(e.target.value); }} defaultValue={""} className="select select-sm h-10 w-full sm:w-44 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none">
                                <option value="">All</option>
                                {categoriesName?.map(category => (
                                    <option key={category._id} value={category._id}>
                                        {category.name}
                                    </option>
                                ))}
                            </select>

                            {/* Page Limit Select */}
                            <select
                                aria-label="Products per page"
                                value={limit}
                                onChange={(e) => {
                                    setLimit(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="select select-sm h-10 w-full sm:w-28 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none"
                            >
                                {PAGE_LIMIT_OPTIONS.map((size) => (
                                    <option key={size} value={size}>
                                        {size} / page
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                            <button type="button" onClick={() => setIsHeldOrdersOpen(true)} className="btn btn-sm h-10 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-medium gap-1.5 cursor-pointer">
                                <PauseCircle size={16} className="text-amber-600" />
                                <span>Held Orders</span>
                                {
                                    heldOrders.length !== 0 &&
                                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold bg-amber-500 text-white">
                                        {heldOrders.length}
                                    </span>
                                }
                            </button>
                        </div>
                    </div>
                    {/* products */}
                    <div className='pt-2 flex-1 overflow-y-auto min-h-0'>
                        {isProductsLoading ? (
                            <div
                                aria-label="Loading products"
                                aria-busy="true"
                                className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 pb-4"
                            >
                                {Array.from({ length: Math.min(limit, 15) }).map((_, idx) => (
                                    <div
                                        key={idx}
                                        className="bg-white rounded-2xl p-3 border border-slate-200 shadow-xs"
                                    >
                                        <div className="skeleton w-full aspect-square rounded-xl" />
                                        <div className="skeleton h-3.5 w-3/4 rounded mt-2" />
                                        <div className="skeleton h-2.5 w-1/2 rounded mt-1.5" />
                                        <div className="border-t border-slate-200 my-2" />
                                        <div className="flex justify-between items-end">
                                            <div className="space-y-1.5 flex-1">
                                                <div className="skeleton h-3.5 w-14 rounded" />
                                                <div className="skeleton h-2.5 w-16 rounded" />
                                            </div>
                                            <div className="skeleton w-7 h-7 rounded-lg shrink-0" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (!products || products.length === 0) ? (
                                <div className="overflow-y-auto w-full py-10  px-4 flex flex-col items-center justify-center text-center gap-3 bg-white rounded-2xl border border-slate-200 shadow-xs">
                                    <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
                                        <Package size={26} />
                                    </div>
                                    <div className="space-y-1">
                                        <h3 className="text-base font-semibold text-slate-800">No products found</h3>
                                        <p className="text-xs text-slate-400 max-w-xs">
                                            There are no products in your catalog. Add products to start selling in POS.
                                        </p>
                                    </div>
                                    <Link href="/add-product" className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm gap-1.5 px-4 mt-1">
                                        <Plus size={16} />
                                        <span>Add New Product</span>
                                    </Link>
                                </div>
                            ) : (


                                <Products products={products} priceType={priceType} cart={cart} setCart={setCart}></Products>

                            )
                        }
                    </div>
                    {productsData?.products?.length > 0 && (
                        <div className="bg-white p-2.5 px-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0 mt-auto z-10">
                            {/* <span className="text-xs text-slate-500 font-medium">
                                Showing <strong className="text-slate-800">{startIndex + 1}</strong>–<strong className="text-slate-800">{endIndex}</strong> of <strong className="text-slate-800">{totalFilteredItems}</strong> products
                            </span> */}

                            {/* <div className="flex items-center justify-between "> */}
                            <span className="text-xs text-slate-500 font-medium">
                                Showing <strong className="text-slate-800">{startIndex}</strong>–<strong className="text-slate-800">{endIndex}</strong> of <strong className="text-slate-800">{totalProductCounts}</strong> products
                                {/* Showing <strong className="text-slate-800">1</strong>–<strong className="text-slate-800">8</strong> of <strong className="text-slate-800">30</strong> products */}
                            </span>
                            <div className='flex items-center gap-1.5'>

                                <button
                                    type="button"
                                    disabled={currentPage === 1}
                                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                    className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium"
                                >
                                    <ChevronLeft size={14} />
                                    <span className="hidden sm:inline">Prev</span>
                                </button>

                                <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
                                    {[...Array(totalPages)].map((_, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => setCurrentPage(i + 1)}
                                            className={`btn btn-xs h-7 w-7 p-0 rounded-lg border font-bold text-xs ${currentPage === i + 1
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                        >
                                            {i + 1}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    disabled={currentPage >= totalPages}
                                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                    className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium"
                                >
                                    <span className="hidden sm:inline">Next</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                            {/* </div> */}
                        </div>
                    )}
                </div>
                {/* right section ==========================================================================================  */}
                <div className='bg-white flex flex-col min-h-0  rounded-2xl border border-slate-200 shadow-xs w-full lg:w-105 xl:w-125'>
                    <div className=' p-3.5 bg-slate-50/70 rounded-t-2xl border-b border-slate-200'>
                        <div className='flex justify-between items-center'>
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <ShoppingCart size={18} className="text-blue-600" />
                                    <h2 className="text-base font-bold text-slate-900">Current Sale</h2>
                                </div>
                                <span className="text-[11px] font-mono text-slate-400">New Sale</span>
                            </div>
                            <div className='flex gap-5 items-center'>
                                <div className="flex items-center bg-slate-200/90 p-0.5 rounded-lg border border-slate-300/70 text-[11px]">
                                    <button
                                        type="button"
                                        onClick={() => handleInvoicePriceTypeChange('retailPrice')}
                                        title="Apply standard Retail Price to current sale"
                                        className={`cursor-pointer px-2 py-0.5 rounded-md transition-all font-bold ${priceType === 'retailPrice' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                                    >
                                        Retail
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleInvoicePriceTypeChange('mrp')}
                                        title="Apply Maximum Retail Price (MRP) to current sale"
                                        className={`cursor-pointer px-2 py-0.5 rounded-md transition-all font-bold ${priceType === 'mrp' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                                    >
                                        MRP
                                    </button>
                                </div>
                                {cart.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleHoldOrder}
                                        title="Hold current sale"
                                        className="btn btn-xs h-7 px-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg font-semibold gap-1 cursor-pointer"
                                    >
                                        <PauseCircle size={14} className="text-amber-600" />
                                        <span>Hold</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleClearCurrentSale}
                                    disabled={isSubmitting || !hasCurrentSaleValues}
                                    title="Clear current sale"
                                    aria-label="Clear current sale"
                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                    <Trash size={16} />
                                </button>
                            </div>
                        </div>


                        <div className="grid grid-cols-2 gap-2 mt-2">
                            <div ref={retailerBoxRef} className="relative">
                                <input
                                    ref={customerNameInputRef}
                                    type="text"
                                    placeholder={isRetailMode ? "Retailer name *" : "Customer name"}
                                    value={customerName}
                                    onFocus={() => {
                                        if (isRetailMode) {
                                            setIsRetailerSuggestOpen(true);
                                        }
                                    }}
                                    onChange={(e) => {
                                        setCustomerName(e.target.value);
                                        if (isRetailMode) {
                                            setIsRetailerSuggestOpen(true);
                                            setHighlightedRetailerIdx(-1);
                                        }
                                    }}
                                    onKeyDown={handleCustomerNameKeyDown}
                                    autoComplete="off"
                                    className={`input input-xs h-8 w-full pl-7 pr-2 bg-white border rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none ${isRetailMode && !trimmedCustomerName ? "border-blue-300" : "border-slate-200"}`}
                                />
                                <User size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />

                                {isRetailMode && isRetailerSuggestOpen && (
                                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto py-1">
                                        {filteredRetailerSuggestions.length > 0 ? (
                                            filteredRetailerSuggestions.map((retailer, idx) => (
                                                <button
                                                    key={retailer._id || retailer.name}
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        handleSelectRetailer(retailer);
                                                    }}
                                                    className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${highlightedRetailerIdx === idx
                                                        ? "bg-blue-50 text-blue-700 font-semibold"
                                                        : "text-slate-700 hover:bg-slate-50"
                                                        }`}
                                                >
                                                    <span className="truncate font-medium">{retailer.name}</span>
                                                    {retailer.phone && (
                                                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                                            {retailer.phone}
                                                        </span>
                                                    )}
                                                </button>
                                            ))
                                        ) : trimmedCustomerName ? (
                                            <div className="px-2.5 py-2 text-[11px] text-blue-700 bg-blue-50/60">
                                                New retailer <strong className="font-semibold">&ldquo;{trimmedCustomerName}&rdquo;</strong> — will be saved on Complete Sale
                                            </div>
                                        ) : (
                                            <div className="px-2.5 py-2 text-[11px] text-slate-400">
                                                Type a retailer name to search or create new
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="relative">
                                <input type="text" placeholder="Phone (e.g. 017...)" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="input input-xs h-8 w-full pl-7 pr-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none" />
                                <Phone size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            </div>

                            {isRetailMode && !isRetailerSuggestOpen && trimmedCustomerName && trimmedCustomerName.toLowerCase() !== "walk-in customer" && !matchedRetailer && (
                                <div className="col-span-2 -mt-0.5 px-1 flex items-center justify-between text-[11px]">
                                    <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                                        <Plus size={12} className="shrink-0" />
                                        <span>New retailer: <strong>{trimmedCustomerName}</strong> (will save on Complete Sale)</span>
                                    </span>
                                </div>
                            )}

                            <div className="relative col-span-2">
                                <input ref={barcodeInputRef} type="text" placeholder="Scan barcode or IMEI & press Enter to add..." onKeyDown={handleBarcode} className="input input-xs h-8 w-full pl-7 pr-7 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none" />
                                <Barcode size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            </div>
                        </div>
                    </div>

                    <div className='flex-1 space-y-2 p-2 overflow-y-auto min-h-0'>
                        {
                            cart?.length > 0 ?
                                cart.map((product, index) => {
                                    const isImeiMissing = Boolean(product.hasImei) && (product.selectedImeis?.length || 0) < product.quantity;
                                    return (
                                        <div key={product.itemKey} className="p-3 bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-all space-y-2">
                                            <div className="flex items-start justify-between gap-2.5">


                                                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/80 overflow-hidden shrink-0 flex items-center justify-center">
                                                    {product.image ? (
                                                        <Image src={customizeImageWidth(product.image, 60)} alt={product.name || 'Cart item'} width={40} height={40} unoptimized className="w-full h-full object-cover" />
                                                    ) : (
                                                        <Package size={18} className="text-slate-400" />
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <h4 className="text-xs font-bold text-slate-900 leading-tight truncate">
                                                        {product.name}
                                                    </h4>
                                                    {product.variantTitle && (
                                                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                                            {product.variantTitle}
                                                        </p>
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeItemFromCart(product.itemKey)}
                                                    className="text-slate-300 cursor-pointer hover:text-rose-500 p-0.5 rounded transition-colors shrink-0"
                                                >
                                                    <X size={15} />
                                                </button>
                                            </div>
                                            {/* IMEI Assignment row if product is IMEI-tracked */}
                                            {product.hasImei && (
                                                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs">
                                                    <div className="flex items-center gap-1.5">
                                                        <Scan size={14} className={isImeiMissing ? 'text-amber-500' : 'text-emerald-500'} />
                                                        <span className="text-[11px] font-medium text-slate-600">
                                                            IMEIs: <strong className={isImeiMissing ? 'text-amber-600' : 'text-emerald-700'}>{(product.selectedImeis?.length || 0)}/{product.quantity}</strong>
                                                        </span>
                                                    </div>
                                                    <button
                                                        onClick={() => setImeiModalItem(product)}
                                                        className={`btn btn-xs h-6 px-2 text-[10px] rounded border font-semibold ${isImeiMissing
                                                            ? 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200 animate-pulse'
                                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                                            }`}
                                                    >
                                                        {isImeiMissing ? 'Assign IMEIs' : 'Edit IMEIs'}
                                                    </button>
                                                </div>
                                            )}

                                            {/* Quantity & Price calculations */}
                                            <div className="flex items-center justify-between pt-1">
                                                <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50">
                                                    <button
                                                        onClick={() => updateQuantity(product.itemKey, -1)}
                                                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-l-lg transition-colors"
                                                    >
                                                        <Minus size={12} />
                                                    </button>
                                                    <span className="w-8 text-center text-xs font-bold text-slate-800">
                                                        {product.quantity}
                                                    </span>
                                                    <button
                                                        onClick={() => updateQuantity(product.itemKey, 1)}
                                                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-r-lg transition-colors"
                                                    >
                                                        <Plus size={12} />
                                                    </button>
                                                </div>

                                                <div className="text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {/* <button
                                                            type="button"
                                                            onClick={() => toggleItemPriceType(product.itemKey)}
                                                            title="Click to toggle between Retail Price and MRP for this item"
                                                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${product.priceType === 'mrp' ? 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200' : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'}`}
                                                        >
                                                            {product.priceType === 'mrp' ? 'MRP' : 'Retail'}
                                                        </button> */}
                                                        <span className="text-xs font-bold text-slate-900 inline-flex items-center">
                                                            <BangladeshiTaka size={13} className="shrink-0" />{Number(product.total || 0).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 flex items-center justify-end">
                                                        <BangladeshiTaka size={10} className="shrink-0" />{Number(product.unitPrice || 0).toLocaleString()} each
                                                    </div>
                                                </div>
                                            </div>


                                        </div>

                                    )

                                }) : (
                                    <div className="flex flex-col items-center justify-center h-full text-center p-6 text-slate-400">
                                        <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-300 mb-2">
                                            <Barcode size={28} />
                                        </div>
                                        <p className="text-sm font-semibold text-slate-600">Cart is empty</p>
                                        <p className="text-xs text-slate-400 mt-1 max-w-50">Click products or scan barcodes on the left to begin</p>
                                    </div>
                                )

                        }


                    </div>

                    <div className=' p-3.5 bg-slate-50/70 rounded-b-2xl border-t border-slate-200 space-y-2'>
                        {/* Breakdown */}
                        <div className="space-y-1 text-xs text-slate-600">
                            <div className="flex justify-between">
                                <span>Subtotal ({totalCartItems} items)</span>
                                <span className="font-semibold text-slate-800 inline-flex items-center"><BangladeshiTaka size={13} className="shrink-0" />{subtotal.toLocaleString()}</span>
                            </div>

                            {/* Discount & Delivery row */}
                            <div className="grid grid-cols-2 gap-2 pt-1 pb-1">
                                <div>
                                    <div className="flex items-center justify-between text-[11px] mb-1">
                                        <span>Discount</span>
                                        <div className="flex gap-1 text-[10px] font-bold">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDiscountType('flat');
                                                    if (discountValue > subtotal) setDiscountValue(subtotal);
                                                }}
                                                className={`px-1.5 py-0.5 rounded ${discountType === 'flat' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}
                                            >
                                                <BangladeshiTaka size={11} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDiscountType('percent');
                                                    if (discountValue > 100) setDiscountValue(100);
                                                }}
                                                className={`px-1.5 py-0.5 rounded ${discountType === 'percent' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}
                                            >
                                                %
                                            </button>
                                        </div>
                                    </div>
                                    <input type="number" min="0" placeholder="0" value={discountValue || ''} onChange={handleDiscount} className="input input-xs h-7 w-full border border-slate-200 bg-white rounded text-xs text-slate-800 focus:outline-none" />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-[11px] mb-1">
                                        <span>Delivery / Courier</span>
                                    </div>
                                    <input type="number" min="0" placeholder="0" value={deliveryFee || ''} onChange={handleDeliveryFee} className="input input-xs h-7 w-full border border-slate-200 bg-white rounded text-xs text-slate-800 focus:outline-none" />
                                </div>
                            </div>

                            {discountAmount > 0 && (
                                <div className="flex justify-between text-emerald-600 font-medium">
                                    <span>Discount Applied {discountType === 'percent' && `(${discountValue}%)`}</span>
                                    <span className="inline-flex items-center">-<BangladeshiTaka size={13} className="shrink-0" />{discountAmount.toLocaleString()}</span>
                                </div>
                            )}

                            {Number(deliveryFee) > 0 && (
                                <div className="flex justify-between text-blue-600 font-medium">
                                    <span>Delivery / Courier Fee</span>
                                    <span className="inline-flex items-center">+<BangladeshiTaka size={13} className="shrink-0" />{Number(deliveryFee).toLocaleString()}</span>
                                </div>
                            )}
                        </div>
                        {/*  */}
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                            <div>
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Payable Amount</span>
                                <div className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-0.5">
                                    <BangladeshiTaka size={20} className="shrink-0" /><span>{totalPayable.toLocaleString()}</span>
                                </div>
                            </div>
                            <div>

                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">Payment method</span>

                                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="select select-xs w-32 h-8 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none">
                                    {['Cash', 'bKash', 'Nagad', 'Card', "Others"].map(method => (
                                        <option key={method} value={method}>{method}</option>
                                    ))}
                                </select>
                            </div>

                        </div>
                        {/*  */}
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs text-slate-600 font-medium inline-flex items-center gap-0.5">Received (<BangladeshiTaka size={11} className="shrink-0" />):</span>
                                <input type="number" min="0" step="any" placeholder={totalPayable ? `${totalPayable.toLocaleString()}` : "0.00"} value={paidAmount} onChange={handlePaidAmount} onFocus={(e) => e.target.select()} className="input input-xs h-7 w-28 border border-slate-300 text-right font-bold text-slate-900 text-xs focus:border-blue-500 focus:outline-none rounded-lg" />
                            </div>

                            {/* Due Amount Banner */}
                            {dueAmount > 0 && (
                                <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 text-xs">
                                    <span className="font-bold text-amber-700">Due Amount :</span>
                                    <span className="font-black text-rose-600 text-sm inline-flex items-center"><BangladeshiTaka size={15} className="shrink-0" />{dueAmount.toLocaleString()}</span>
                                </div>
                            )}

                            {/* Change Return Banner (if customer overpaid) */}
                            {Number(paidAmount) > totalPayable && (
                                <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 text-xs">
                                    <span className="font-semibold text-slate-600">Change Return :</span>
                                    <span className="font-bold text-emerald-600 text-sm inline-flex items-center"><BangladeshiTaka size={15} className="shrink-0" />{changeDue.toLocaleString()}</span>
                                </div>
                            )}

                            {/* Paid in Full Badge */}
                            {/* {(paidAmount === '' || Number(paidAmount) === totalPayable) && totalPayable > 0 && (
                                <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 text-xs">
                                    <span className="text-slate-500 font-medium">Status:</span>
                                    <span className="font-bold text-emerald-600 text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                        ✓ Paid in Full
                                    </span>
                                </div>
                            )} */}
                        </div>
                        {/*  */}
                        <button type="button" disabled={isSubmitting || cart.length === 0} onClick={handleCompleteSale} className='btn btn-primary rounded-xl w-full'>{isSubmitting ? 'Processing...' : 'Complete sale'} <ArrowRight className='mt-1' size={18} /></button>

                    </div>

                </div>
            </div>

            {/* DaisyUI IMEI Assignment Modal */}
            {imeiModalItem && (
                <dialog className="modal modal-open z-50">
                    <div className="modal-box bg-white border border-slate-200 shadow-2xl max-w-md p-5 rounded-2xl">
                        {/* Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">Assign IMEI Serials</h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {imeiModalItem.name} {imeiModalItem.variantTitle ? `(${imeiModalItem.variantTitle})` : ''}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setImeiModalItem(null)}
                                className="btn btn-sm btn-circle btn-ghost text-slate-400 hover:text-slate-700"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="py-4 space-y-3.5">
                            {/* Status indicator banner */}
                            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 p-2.5 rounded-xl">
                                <div className="text-xs text-slate-600">
                                    Units in cart: <strong className="text-slate-900">{imeiModalItem.quantity}</strong>
                                </div>
                                <div className={`text-xs font-bold px-2.5 py-1 rounded-lg ${(imeiModalItem.selectedImeis?.length || 0) === imeiModalItem.quantity
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                                    }`}>
                                    {(imeiModalItem.selectedImeis?.length || 0)} / {imeiModalItem.quantity} Assigned
                                </div>
                            </div>

                            {/* Barcode / IMEI Scanner input */}
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                    Scan IMEI Barcode
                                </label>
                                <form onSubmit={handleModalImeiScan} className="relative">
                                    <input
                                        ref={modalImeiInputRef} type="text"
                                        placeholder="Scan barcode or type IMEI & press Enter..."
                                        value={modalImeiInput} onChange={(e) => setModalImeiInput(e.target.value)}
                                        className="input input-sm h-10 w-full pl-9 pr-20 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
                                    />
                                    <Scan size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <button
                                        type="submit"
                                        className="btn btn-xs h-7 absolute right-1.5 top-1/2 -translate-y-1/2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg border-none text-[11px] px-3 font-semibold"
                                    >
                                        Assign
                                    </button>
                                </form>
                            </div>

                            {/* Currently Assigned IMEIs */}
                            {(imeiModalItem.selectedImeis?.length || 0) > 0 && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-slate-700">Currently Assigned:</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCart((prev) => prev.map((item) => item.itemKey === imeiModalItem.itemKey ? { ...item, selectedImeis: [] } : item));
                                                setImeiModalItem((prev) => ({ ...prev, selectedImeis: [] }));
                                            }}
                                            className="text-[10px] text-rose-500 hover:text-rose-700 font-medium"
                                        >
                                            Clear All
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {imeiModalItem.selectedImeis.map((imei, idx) => (
                                            <span
                                                key={getImeiKey(imei) || idx}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 font-mono text-xs font-semibold"
                                            >
                                                <Check size={12} className="text-emerald-600" />
                                                <span>{getImeiDisplayText(imei)}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveAssignedImei(imei)}
                                                    className="text-emerald-500 hover:text-rose-600 cursor-pointer"
                                                >
                                                    <X size={13} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Available Stock Serials to click directly */}
                            <div className="space-y-1.5">
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                    Or Click from Stock ({imeiModalItem.availableImeis?.length || 0})
                                </label>
                                <div className="max-h-36 overflow-y-auto space-y-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200">
                                    {imeiModalItem.availableImeis?.length > 0 ? (
                                        imeiModalItem.availableImeis.map((imei, idx) => {
                                            const isSelected = (imeiModalItem.selectedImeis || []).some(
                                                (s) => getImeiKey(s) === getImeiKey(imei)
                                            );
                                            return (
                                                <div
                                                    key={getImeiKey(imei) || idx}
                                                    onClick={() => (isSelected ? handleRemoveAssignedImei(imei) : handleAssignImei(imei))}
                                                    className={`p-2 rounded-lg border text-xs font-mono flex items-center justify-between cursor-pointer transition-all ${isSelected
                                                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                                                        : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <Barcode size={14} className={isSelected ? 'text-white' : 'text-slate-400'} />
                                                        <span>{getImeiDisplayText(imei)}</span>
                                                    </div>
                                                    <span className="text-[10px]">{isSelected ? 'Assigned ✓' : 'Click to add'}</span>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="text-center py-4 text-xs text-slate-400">
                                            No pre-registered IMEIs in stock. Scan or type above.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="modal-action border-t border-slate-200 pt-3 flex items-center justify-between">
                            <span className="text-xs text-slate-500 font-medium">
                                {(imeiModalItem.selectedImeis?.length || 0) < imeiModalItem.quantity
                                    ? `Need ${imeiModalItem.quantity - (imeiModalItem.selectedImeis?.length || 0)} more`
                                    : '✓ All assigned'}
                            </span>
                            <button
                                type="button"
                                onClick={() => setImeiModalItem(null)}
                                className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                    <form method="dialog" className="modal-backdrop">
                        <button type="button" onClick={() => setImeiModalItem(null)}>close</button>
                    </form>
                </dialog>
            )}
            <HeldOrdersModal
                isOpen={isHeldOrdersOpen}
                onClose={() => {
                    setIsHeldOrdersOpen(false);
                    setResumeErrorState(null);
                }}
                heldOrders={heldOrders}
                onRemove={handleRemoveHeldOrder}
                onResume={handleResumeHeldOrder}
                resumingOrderId={resumingOrderId}
                resumeError={resumeErrorState}
            />
            <SaleInvoicePreviewModal
                isOpen={Boolean(completedSale)}
                sale={completedSale}
                onClose={() => setCompletedSale(null)}
            />
        </div>
    );
};

export default Pos;
