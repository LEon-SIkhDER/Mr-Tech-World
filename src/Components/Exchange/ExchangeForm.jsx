'use client';
import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { ArrowLeft, Smartphone, Wrench, DollarSign, User, CheckCircle2, RotateCcw, Package, Hash, BatteryCharging, X, ImageIcon, ZoomIn, ZoomOut, Check, Camera, Plus, ExternalLink, Search, ShoppingBag, ArrowRightLeft, BangladeshiTaka, ShieldAlert, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import showSwal from '@/utils/showSwal';
import imageCompression from 'browser-image-compression';
import upLoadImagesToCloudinary from '@/app/lib/upLoadImagesToCloudinary';
import customizeImageWidth from '@/app/lib/customizeImageWidth';

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;
const VALID_CASH_METHODS = ['Cash', 'bKash', 'Nagad', 'Card', 'Bank Transfer', 'Others'];

// Physical Condition Grading Tiers
const CONDITION_GRADES = [
    {
        id: 'good',
        label: 'Good',
        score: '8-9/10',
        color: 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100',
        desc: 'Minor signs of use, fully functional'
    },
    {
        id: 'average',
        label: 'Average',
        score: '6-7/10',
        color: 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100',
        desc: 'Visible scratches, paint wear or dents'
    },
    {
        id: 'damaged',
        label: 'Damaged',
        score: 'Physical Damage',
        color: 'bg-orange-50 text-orange-700 border-orange-300 hover:bg-orange-100',
        desc: 'Cracked screen, broken body or damaged parts'
    },
    {
        id: 'faulty',
        label: 'Faulty',
        score: 'Not Fully Functional',
        color: 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100',
        desc: 'Functional issues with hardware or software'
    }
];

// Quick Clickable Issue Chips for rapid counter inspection
const COMMON_ISSUE_CHIPS = [
    'Face ID Disabled',
    'TrueTone Missing',
    'Back Glass Cracked',
    'Display Green Line',
    'Camera Vibration / Blur',
    'Microphone / Speaker Low',
    'Non-Genuine Battery Warning',
    'Display Replaced (OLED)',
    'Fingerprint Not Working',
    'Charging Port Loose'
];

const initialFormState = {
    // 1. Customer Exchange Device Info
    productName: '',
    brand: '',
    model: '',
    variant: '',
    category: '',
    usedTime: '',
    batteryHealth: '',
    imei1: '',
    imei2: '',
    physicalGrade: 'good',

    // 2. Inspection & Checks
    hasRepairHistory: false,
    repairHistoryDetails: '',
    hasDeviceIssues: false,
    deviceIssuesDetails: '',

    // Accessories
    accessories: {
        box: false,
        charger: false,
        memo: false
    },

    // 3. Valuation & Financial Inputs
    exchangeValue: '',       // Customer Old Phone Valuation / Agreed Buying Price (৳)
    storeDiscount: '',      // Discount on Store Phone (৳ or %)
    discountType: 'flat',   // 'flat' (৳) or 'percent' (%)
    targetResalePrice: '',  // Expected shop resale price for used phone (৳)
    repairCost: '',         // Estimated refurbishment / repair cost (৳)

    // 4. Payment Settlement Controls
    paymentMethod: 'Cash',      // 'Cash', 'bKash', 'Nagad', 'Bank Transfer'
    customerPaidAmount: '',     // Extra money received from customer (for Option 2 - Pay-In)
    shopPayoutAmount: '',       // Money given to customer (for Options 3 & 4 - Pay-Out & Purchase)

    // 5. Seller KYC
    sellerName: '',
    sellerNumber: '',
    sellerAddress: '',
    sellerNid: '',
    notes: '',

    // 6. Product Status Lifecycle ('pending_repair' | 'active' | 'inactive' | 'sold')
    status: 'active',
    isPendingRepair: false
};

const DEFAULT_VARIANT_SPEC_FIELDS = [
    { id: 'spec-ram', name: 'RAM', placeholder: 'e.g. 8GB', isDefault: true },
    { id: 'spec-storage', name: 'Storage', placeholder: 'e.g. 256GB', isDefault: true },
    { id: 'spec-color', name: 'Color', placeholder: 'e.g. Space Black', isDefault: true }
];

const createDefaultVariantSpecs = () =>
    DEFAULT_VARIANT_SPEC_FIELDS.map((field) => ({ ...field, value: '' }));

const buildVariantSpecsFromExchange = (exchange) => {
    const rawAttributes =
        (Array.isArray(exchange?.inboundVariantAttributes) && exchange.inboundVariantAttributes.length > 0
            ? exchange.inboundVariantAttributes
            : null) ||
        (Array.isArray(exchange?.variants?.[0]?.attributes) && exchange.variants[0].attributes.length > 0
            ? exchange.variants[0].attributes
            : null) ||
        (Array.isArray(exchange?.inboundProduct?.variants?.[0]?.attributes) &&
        exchange.inboundProduct.variants[0].attributes.length > 0
            ? exchange.inboundProduct.variants[0].attributes
            : null);

    if (rawAttributes) {
        const specs = createDefaultVariantSpecs();
        rawAttributes.forEach((attr, idx) => {
            const attrName = String(attr?.name || '').trim();
            const attrVal = String(attr?.value ?? (Array.isArray(attr?.values) ? attr.values[0] : '') ?? '').trim();
            if (!attrName || !attrVal) return;

            const defaultMatch = specs.find(
                (s) => s.isDefault && s.name.toLowerCase() === attrName.toLowerCase()
            );
            if (defaultMatch) {
                defaultMatch.value = attrVal;
            } else {
                specs.push({
                    id: `spec-saved-${idx}`,
                    name: attrName,
                    value: attrVal,
                    placeholder: 'e.g. Value',
                    isDefault: false
                });
            }
        });
        return specs;
    }

    const legacyTitle = String(exchange?.inboundVariantTitle || '').trim();
    if (legacyTitle && legacyTitle !== 'Standard') {
        return [
            ...createDefaultVariantSpecs(),
            {
                id: 'spec-legacy',
                name: 'Variant',
                value: legacyTitle,
                placeholder: 'e.g. Value',
                isDefault: false
            }
        ];
    }

    return createDefaultVariantSpecs();
};

const getImeiStr = (im) => (typeof im === 'object' && im !== null ? String(im.imei1 || '').trim() : String(im || '').trim());

const isSettlementTx = (tx) => {
    const hasExplicitRemaining =
        tx?.remainingDue !== null &&
        tx?.remainingDue !== undefined &&
        tx?.remainingDue !== '' &&
        Number.isFinite(Number(tx.remainingDue));
    if (hasExplicitRemaining) return true;

    const text = `${tx?.description || ''} ${tx?.note || ''} ${tx?.title || ''} ${tx?.type || ''}`.toLowerCase();
    return text.includes('due settlement') || text.includes('settlement');
};

const buildEditDefaults = (exchange) => {
    if (!exchange) return null;

    const isInboundSold = exchange.deviceStatus === 'sold' || exchange.deviceStatus === 'removed';
    const hasOutboundReturn = Boolean(exchange.linkedSale?.returnStatus && exchange.linkedSale.returnStatus !== 'none');

    const salePayments = Array.isArray(exchange.salePayments)
        ? exchange.salePayments
        : Array.isArray(exchange.linkedSale?.payments)
            ? exchange.linkedSale.payments
            : [];
    const purchasePayments = Array.isArray(exchange.payments) ? exchange.payments : [];

    const mapEditableSettlement = (p, idx, prefix) => ({
        paymentId: p?.paymentId || `${prefix}-${idx}`,
        method: VALID_CASH_METHODS.includes(p?.method) ? p.method : 'Cash',
        amount: p?.amount !== undefined && p?.amount !== null ? String(Number(p.amount) || 0) : '',
        date: p?.date || null,
        note: p?.note || p?.description || ''
    });

    const saleSettlements = salePayments.filter(isSettlementTx).map((p, idx) => mapEditableSettlement(p, idx, 'sale-settle'));
    const purchaseSettlements = purchasePayments.filter(isSettlementTx).map((p, idx) => mapEditableSettlement(p, idx, 'purchase-settle'));
    const saleSettledTotal = roundMoney(saleSettlements.reduce((sum, p) => sum + (Number(p?.amount) || 0), 0));
    const purchaseSettledTotal = roundMoney(purchaseSettlements.reduce((sum, p) => sum + (Number(p?.amount) || 0), 0));

    const initialCustomerPaid = salePayments
        .filter((p) => !isSettlementTx(p) && p?.method !== 'Exchange')
        .reduce((sum, p) => sum + (Number(p?.amount) || 0), 0);

    const initialShopPayout = purchasePayments
        .filter((p) => !isSettlementTx(p) && p?.method !== 'Exchange')
        .reduce((sum, p) => sum + (Number(p?.amount) || 0), 0);

    const targetProd = exchange.targetProduct || null;
    const rawCat = exchange.productCategory?._id || exchange.productCategory || '';

    const resolvedDiscountType =
        exchange.linkedSale?.discountType ||
        exchange.exchangeDetails?.targetProduct?.discountType ||
        targetProd?.discountType ||
        'flat';
    const rawDiscountValue =
        exchange.linkedSale?.discountValue ??
        exchange.exchangeDetails?.targetProduct?.discountValue ??
        targetProd?.discountValue ??
        exchange.exchangeDetails?.settlementSummary?.rawDiscount ??
        null;
    const storeMrpBase = Number(exchange.storeBasePrice ?? targetProd?.mrp ?? 0);
    const fallbackDiscountAmt = Number(exchange.storeDiscountAmount) || 0;
    const resolvedStoreDiscount =
        rawDiscountValue !== null && rawDiscountValue !== undefined && Number(rawDiscountValue) > 0
            ? String(rawDiscountValue)
            : fallbackDiscountAmt > 0
                ? resolvedDiscountType === 'percent' && storeMrpBase > 0
                    ? String(Math.round((fallbackDiscountAmt / storeMrpBase) * 10000) / 100)
                    : String(fallbackDiscountAmt)
                : '';

    const formData = {
        productName: exchange.productName || '',
        brand: exchange.productBrand || '',
        model: exchange.productModel || '',
        variant: exchange.inboundVariantTitle === 'Standard' ? '' : (exchange.inboundVariantTitle || ''),
        category: typeof rawCat === 'string' ? rawCat : String(rawCat || ''),
        usedTime: exchange.usedTime ?? '',
        batteryHealth: exchange.batteryHealth ?? '',
        imei1: exchange.inboundImei1 || '',
        imei2: exchange.inboundImei2 || '',
        physicalGrade: exchange.physicalGrade || 'good',
        hasRepairHistory: Boolean(exchange.hasRepairHistory),
        repairHistoryDetails: exchange.repairHistoryDetails || '',
        hasDeviceIssues: Boolean(exchange.hasDeviceIssues),
        deviceIssuesDetails: exchange.deviceIssuesDetails || '',
        accessories: {
            box: Boolean(exchange.accessories?.box),
            charger: Boolean(exchange.accessories?.charger),
            memo: Boolean(exchange.accessories?.memo)
        },
        exchangeValue: exchange.exchangeValue !== undefined && exchange.exchangeValue !== null ? String(exchange.exchangeValue) : '',
        storeDiscount: resolvedStoreDiscount,
        discountType: resolvedDiscountType,
        targetResalePrice: exchange.targetResalePrice ? String(exchange.targetResalePrice) : '',
        repairCost: exchange.repairCost ? String(exchange.repairCost) : '',
        paymentMethod: VALID_CASH_METHODS.includes(exchange.cashPaymentMethod)
            ? exchange.cashPaymentMethod
            : 'Cash',
        customerPaidAmount: initialCustomerPaid > 0 ? String(initialCustomerPaid) : '',
        shopPayoutAmount: initialShopPayout > 0 ? String(initialShopPayout) : '',
        sellerName: exchange.customer?.name || exchange.customerName || '',
        sellerNumber: exchange.customer?.phone || '',
        sellerAddress: exchange.customer?.address || '',
        sellerNid: exchange.customer?.nid || '',
        notes: exchange.notes || exchange.note || '',
        status: exchange.isPendingRepair ? 'pending_repair' : (exchange.deviceStatus || 'active'),
        isPendingRepair: Boolean(exchange.isPendingRepair && !isInboundSold)
    };

    const rawPhotos = Array.isArray(exchange.phonePhotos) && exchange.phonePhotos.length > 0
        ? exchange.phonePhotos
        : Array.isArray(exchange.inboundProduct?.images)
            ? exchange.inboundProduct.images
            : [];
    const phoneImages = rawPhotos
        .map((p, idx) => {
            const url = typeof p === 'string' ? p : p?.url;
            if (!url) return null;
            return {
                url,
                publicId: p?.publicId || '',
                preview: url,
                name: p?.fileName || `Existing Photo #${idx + 1}`,
                size: p?.fileSize || 'Saved',
                label: p?.label || `Device Photo #${idx + 1}`,
                isExisting: true
            };
        })
        .filter(Boolean);

    let selectedTargetProduct = null;
    let selectedVariant = null;
    let selectedTargetImei = null;

    if (exchange.hasStoreDevice && targetProd) {
        const liveDoc = exchange.targetProductDoc;
        const origImei = targetProd.selectedImei || (Array.isArray(targetProd.imeis) ? targetProd.imeis[0] : null) || null;
        const origImeiStr = getImeiStr(origImei);

        if (liveDoc && Array.isArray(liveDoc.variants)) {
            const tVarId = String(targetProd.variantId || '').trim();
            const tBarcode = String(targetProd.barcode || '').trim();
            const tVarTitle = String(targetProd.variantTitle || '').trim();

            const hydratedVariants = liveDoc.variants.map((v) => {
                const isOrigVariant =
                    (tVarId && String(v.variantId || '').trim() === tVarId) ||
                    (!tVarId && tBarcode && String(v.barcode || '').trim() === tBarcode) ||
                    (!tVarId && tVarTitle && String(v.title || '').trim() === tVarTitle);
                if (!isOrigVariant) return v;

                const vImeis = Array.isArray(v.imeis) ? [...v.imeis] : [];
                if (origImei && origImeiStr && !vImeis.some((im) => getImeiStr(im) === origImeiStr)) {
                    vImeis.unshift(origImei);
                }
                const savedMrp = Number(targetProd.mrp || 0);
                return {
                    ...v,
                    ...(savedMrp > 0 ? { mrp: savedMrp, retailPrice: savedMrp } : {}),
                    quantity: (Number(v.quantity) || 0) + 1,
                    imeis: vImeis,
                    isOriginalSelectedVariant: true
                };
            });

            selectedTargetProduct = {
                ...liveDoc,
                image: liveDoc.image || (typeof liveDoc.images?.[0] === 'string' ? liveDoc.images[0] : liveDoc.images?.[0]?.url) || targetProd.image || '',
                variants: hydratedVariants
            };
            selectedVariant = hydratedVariants.find((v) => v.isOriginalSelectedVariant) || hydratedVariants[0] || null;
        } else {
            const fallbackVariant = {
                variantId: targetProd.variantId || '',
                title: targetProd.variantTitle || 'Standard',
                barcode: targetProd.barcode || '',
                mrp: targetProd.mrp || targetProd.finalPrice || 0,
                retailPrice: targetProd.mrp || targetProd.finalPrice || 0,
                quantity: 1,
                imeis: origImei ? [origImei] : [],
                isOriginalSelectedVariant: true
            };
            selectedTargetProduct = {
                _id: targetProd.productId,
                name: targetProd.name,
                brand: targetProd.brand,
                model: targetProd.model,
                image: targetProd.image,
                hasImei: Boolean(origImei),
                variants: [fallbackVariant]
            };
            selectedVariant = fallbackVariant;
        }
        selectedTargetImei = origImei;
    }

    return {
        isInboundSold,
        hasOutboundReturn,
        saleSettlements,
        purchaseSettlements,
        saleSettledTotal,
        purchaseSettledTotal,
        formData,
        variantSpecs: buildVariantSpecsFromExchange(exchange),
        phoneImages,
        selectedTargetProduct,
        selectedVariant,
        selectedTargetImei
    };
};

const ExchangeForm = ({ mode = 'create', initialExchange = null }) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const isEditMode = mode === 'edit' && Boolean(initialExchange);
    const editDefaults = isEditMode ? buildEditDefaults(initialExchange) : null;

    const isInboundSold = editDefaults?.isInboundSold || false;
    const hasOutboundReturn = editDefaults?.hasOutboundReturn || false;
    const [saleSettlements, setSaleSettlements] = useState(() => editDefaults?.saleSettlements || []);
    const [purchaseSettlements, setPurchaseSettlements] = useState(() => editDefaults?.purchaseSettlements || []);
    const saleSettledTotal = roundMoney(
        saleSettlements.reduce((sum, p) => sum + Math.max(0, Number(p?.amount) || 0), 0)
    );
    const purchaseSettledTotal = roundMoney(
        purchaseSettlements.reduce((sum, p) => sum + Math.max(0, Number(p?.amount) || 0), 0)
    );
    const hadOriginalSettlements =
        (editDefaults?.saleSettlements?.length || 0) > 0 || (editDefaults?.purchaseSettlements?.length || 0) > 0;
    const hasExistingSettlements = saleSettlements.length > 0 || purchaseSettlements.length > 0;

    const handleUpdateSettlement = (kind, paymentId, field, value) => {
        const setter = kind === 'sale' ? setSaleSettlements : setPurchaseSettlements;
        setter((prev) =>
            prev.map((item) => {
                if (item.paymentId !== paymentId) return item;
                if (field === 'amount') {
                    if (value === '') return { ...item, amount: '' };
                    const parsed = Number(value);
                    if (Number.isNaN(parsed) || parsed < 0) return item;
                    return { ...item, amount: value };
                }
                return { ...item, [field]: value };
            })
        );
    };

    const handleDeleteSettlement = (kind, paymentId) => {
        const setter = kind === 'sale' ? setSaleSettlements : setPurchaseSettlements;
        setter((prev) => prev.filter((item) => item.paymentId !== paymentId));
    };

    const handleRestoreSettlements = () => {
        if (!editDefaults) return;
        setSaleSettlements(editDefaults.saleSettlements || []);
        setPurchaseSettlements(editDefaults.purchaseSettlements || []);
        toast.success('Restored original recorded installments');
    };

    const [formData, setFormData] = useState(() => editDefaults?.formData || initialFormState);
    const [variantSpecs, setVariantSpecs] = useState(() => editDefaults?.variantSpecs || createDefaultVariantSpecs());
    const nextSpecIdRef = useRef(0);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const activeVariantSpecs = variantSpecs.filter(
        (spec) => String(spec.name || '').trim() && String(spec.value || '').trim()
    );
    const computedVariantTitle = activeVariantSpecs.length > 0
        ? activeVariantSpecs.map((spec) => spec.value.trim()).join(' / ')
        : 'Standard';

    const handleVariantSpecChange = (id, field, val) => {
        setVariantSpecs((prev) =>
            prev.map((spec) => (spec.id === id ? { ...spec, [field]: val } : spec))
        );
    };

    const handleAddVariantSpec = () => {
        nextSpecIdRef.current += 1;
        setVariantSpecs((prev) => [
            ...prev,
            {
                id: `spec-custom-${nextSpecIdRef.current}`,
                name: '',
                value: '',
                placeholder: 'e.g. Value',
                isDefault: false
            }
        ]);
    };

    const handleRemoveVariantSpec = (id) => {
        setVariantSpecs((prev) => prev.filter((spec) => spec.id !== id));
    };

    // Phone Condition Photos State
    const [phoneImages, setPhoneImages] = useState(() => editDefaults?.phoneImages || []);
    const phoneInputRef = useRef(null);
    const compressedCache = useRef(new Map());

    // Fullscreen Image Lightbox Modal State
    const [lightboxImage, setLightboxImage] = useState(null);
    const [zoomScale, setZoomScale] = useState(1);

    const handleOpenLightbox = (img) => {
        setZoomScale(1);
        setLightboxImage(img);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && lightboxImage) setLightboxImage(null);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxImage]);

    // ========================================================
    // STORE TARGET PRODUCT SEARCH & SELECTION
    // ========================================================
    const { data: categoriesName = [] } = useQuery({
        queryKey: ['categoriesName-v2'],
        queryFn: async () => {
            try {
                const { data } = await axiosInstance.get('/categories/names', { timeout: 1200 });
                return Array.isArray(data) ? data : [];
            } catch {
                return [];
            }
        },
        retry: false
    });

    const defaultSmartphoneCategoryId = categoriesName.find(
        (c) => c.name?.toLowerCase().replace(/\s+/g, '').includes('smartphone') || c.name?.toLowerCase().includes('phone')
    )?._id || '';

    const [productSearchInput, setProductSearchInput] = useState('');
    const [debouncedProductSearch, setDebouncedProductSearch] = useState('');
    const [selectedProductCategory, setSelectedProductCategory] = useState('');
    const [selectedTargetProduct, setSelectedTargetProduct] = useState(() => editDefaults?.selectedTargetProduct || null);
    const [selectedVariant, setSelectedVariant] = useState(() => editDefaults?.selectedVariant || null);
    const [selectedTargetImei, setSelectedTargetImei] = useState(() => editDefaults?.selectedTargetImei || null);
    const searchDebounceTimer = useRef(null);

    const getImeiValue = (im) => (typeof im === 'object' && im !== null ? (im.imei1 || '') : String(im || ''));

    const handleProductSearchChange = (e) => {
        const val = e.target.value;
        setProductSearchInput(val);
        if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current);
        searchDebounceTimer.current = setTimeout(() => {
            setDebouncedProductSearch(val);
        }, 250);
    };

    const handleClearProductSearch = () => {
        if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current);
        setProductSearchInput('');
        setDebouncedProductSearch('');
    };

    useEffect(() => {
        return () => {
            if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current);
        };
    }, []);

    const { data: catalogProducts = [], isLoading: isLoadingCatalog, isFetching: isFetchingCatalog, isError: isCatalogError } = useQuery({
        queryKey: ['products-for-exchange-target', debouncedProductSearch, selectedProductCategory],
        queryFn: async () => {
            const searchParam = encodeURIComponent(debouncedProductSearch.trim());
            const catParam = encodeURIComponent(selectedProductCategory.trim());
            const { data } = await axiosInstance.get(
                `/products/pos?search=${searchParam}&category=${catParam}&limit=12&skip=0`,
                { timeout: 3000 }
            );
            return data;
        },
        select: (data) => (Array.isArray(data?.products) ? data.products : []),
        placeholderData: keepPreviousData,
        staleTime: 1000 * 60 * 5, // Keep cached data fresh for 5 mins (prevents unwanted background refetches)
        refetchOnWindowFocus: false, // Prevents refetching and replacing data when switching tabs/windows
        refetchOnReconnect: false,
        retry: false
    });

    const displayCatalogProducts = isEditMode && editDefaults?.selectedTargetProduct
        ? catalogProducts.map((prod) =>
            String(prod?._id) === String(editDefaults.selectedTargetProduct._id)
                ? { ...prod, variants: editDefaults.selectedTargetProduct.variants }
                : prod
        )
        : catalogProducts;

    const getProductStock = (prod) =>
        Array.isArray(prod?.variants) && prod.variants.length > 0
            ? prod.variants.reduce((sum, v) => sum + (Number(v.quantity) || 0), 0)
            : (Number(prod?.quantity) || 0);

    const handleSelectTargetProduct = (prod) => {
        if (getProductStock(prod) <= 0) {
            toast.error(`${prod?.name || 'This product'} is out of stock!`);
            return;
        }
        setSelectedTargetProduct(prod);
        if (Array.isArray(prod?.variants) && prod.variants.length > 0) {
            const queryTerm = productSearchInput.trim().toLowerCase();
            let matchedVariant = null;
            let matchedImei = null;

            // If user searched by IMEI/barcode, auto-select the matching variant & IMEI
            if (queryTerm) {
                for (const v of prod.variants) {
                    if ((Number(v.quantity) || 0) <= 0) continue;
                    const vImeis = Array.isArray(v.imeis) ? v.imeis : [];
                    const foundImei = vImeis.find((im) => {
                        const im1 = getImeiValue(im).toLowerCase();
                        const im2 = (typeof im === 'object' && im !== null ? String(im.imei2 || '') : '').toLowerCase();
                        return im1 === queryTerm || im2 === queryTerm || im1.includes(queryTerm) || im2.includes(queryTerm);
                    });
                    if (foundImei) {
                        matchedVariant = v;
                        matchedImei = foundImei;
                        break;
                    }
                    if (String(v.barcode || '').trim().toLowerCase() === queryTerm) {
                        matchedVariant = v;
                        matchedImei = vImeis.length === 1 ? vImeis[0] : null;
                        break;
                    }
                }
            }

            const chosenVariant = matchedVariant || prod.variants.find((v) => (Number(v.quantity) || 0) > 0) || null;
            setSelectedVariant(chosenVariant);
            const variantImeis = Array.isArray(chosenVariant?.imeis) ? chosenVariant.imeis : [];
            setSelectedTargetImei(matchedImei || (variantImeis.length === 1 ? variantImeis[0] : null));
        } else {
            setSelectedVariant(null);
            setSelectedTargetImei(null);
        }
    };

    const handleClearTargetProduct = () => {
        setSelectedTargetProduct(null);
        setSelectedVariant(null);
        setSelectedTargetImei(null);
        setFormData((prev) => ({ ...prev, storeDiscount: '' }));
    };

    const handleSelectVariant = (variant) => {
        if ((Number(variant?.quantity) || 0) <= 0) {
            toast.error(`${variant?.title || 'This variant'} is out of stock!`);
            return;
        }
        setSelectedVariant(variant);
        const variantImeis = Array.isArray(variant?.imeis) ? variant.imeis : [];
        setSelectedTargetImei(variantImeis.length === 1 ? variantImeis[0] : null);
    };

    // Generic text/number handler
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => {
            let processedValue = value;

            // Store Device Discount % cannot be more than 100
            if (name === 'storeDiscount' && prev.discountType === 'percent') {
                if (value !== '') {
                    const num = Number(value);
                    if (num > 100) {
                        processedValue = '100';
                    } else if (num < 0) {
                        processedValue = '0';
                    }
                }
            }

            // Customer Paid Amount cannot exceed the required customerDue minus prior settlements
            if (name === 'customerPaidAmount') {
                if (value !== '') {
                    const num = Number(value);
                    const maxAllowed = roundMoney(Math.max(0, (settlement?.customerDue ?? 0) - saleSettledTotal));
                    if (num > maxAllowed) {
                        processedValue = String(maxAllowed);
                    } else if (num < 0) {
                        processedValue = '0';
                    }
                }
            }

            // Shop Payout Amount cannot exceed the required shopRefund minus prior settlements
            if (name === 'shopPayoutAmount') {
                if (value !== '') {
                    const num = Number(value);
                    const maxAllowed = roundMoney(Math.max(0, (settlement?.shopRefund ?? 0) - purchaseSettledTotal));
                    if (num > maxAllowed) {
                        processedValue = String(maxAllowed);
                    } else if (num < 0) {
                        processedValue = '0';
                    }
                }
            }

            const updated = {
                ...prev,
                [name]: processedValue
            };

            // Smart auto-check: if repair cost is entered (>0) during creation, default to 'pending_repair'
            if (name === 'repairCost' && !isEditMode && !isInboundSold) {
                const hasCost = Number(value) > 0;
                if (hasCost && !prev.isPendingRepair) {
                    updated.isPendingRepair = true;
                    updated.status = 'pending_repair';
                }
            }

            return updated;
        });
    };

    // Checkbox toggles
    const handleToggle = (field) => {
        setFormData((prev) => {
            const nextValue = !prev[field];
            const updated = { ...prev, [field]: nextValue };

            if (!nextValue) {
                if (field === 'hasRepairHistory') updated.repairHistoryDetails = '';
                if (field === 'hasDeviceIssues') updated.deviceIssuesDetails = '';
            }
            return updated;
        });
    };

    const handleAddIssueChip = (chipText) => {
        setFormData((prev) => {
            const current = prev.deviceIssuesDetails.trim();
            const items = current ? current.split(',').map((s) => s.trim()).filter(Boolean) : [];
            const exists = items.includes(chipText);

            let nextItems = exists ? items.filter((item) => item !== chipText) : [...items, chipText];
            return {
                ...prev,
                hasDeviceIssues: nextItems.length > 0,
                deviceIssuesDetails: nextItems.join(', ')
            };
        });
    };

    const handleAccessoryChange = (key) => {
        setFormData((prev) => ({
            ...prev,
            accessories: {
                ...prev.accessories,
                [key]: !prev.accessories[key]
            }
        }));
    };

    // ========================================================
    // AUTOMATIC TRANSACTION TYPE DETECTOR & SETTLEMENT ENGINE
    // Purely defined automatically according to form inputs!
    // ========================================================
    const settlement = (() => {
        const exchangeVal = roundMoney(Math.max(0, Number(formData.exchangeValue) || 0));

        // Store device official MRP derived directly from selected target product & variant
        const storeBasePrice = selectedTargetProduct
            ? roundMoney(Math.max(0, Number(selectedVariant?.mrp || selectedVariant?.retailPrice || selectedTargetProduct?.mrp || selectedTargetProduct?.retailPrice || 0)))
            : 0;

        const rawDiscount = Math.max(0, Number(formData.storeDiscount) || 0);
        const discountAmount = roundMoney(
            formData.discountType === 'percent'
                ? Math.min(storeBasePrice, (storeBasePrice * Math.min(100, rawDiscount)) / 100)
                : Math.min(storeBasePrice, rawDiscount)
        );

        const targetPrice = roundMoney(Math.max(0, storeBasePrice - discountAmount));

        const hasStoreDevice = Boolean(selectedTargetProduct);

        // ----------------------------------------------------
        // OPTION 4: PURCHASE (Customer sells phone and gets the whole money)
        // Trigger: No store phone selected
        // ----------------------------------------------------
        if (!hasStoreDevice) {
            const rawPayout = Math.max(0, Number(formData.shopPayoutAmount) || 0);
            const maxInitialPayout = roundMoney(Math.max(0, exchangeVal - purchaseSettledTotal));
            const actualPayout = roundMoney(Math.min(maxInitialPayout, rawPayout));
            const remainingPayout = roundMoney(Math.max(0, exchangeVal - actualPayout - purchaseSettledTotal));

            return {
                optionId: 4,
                key: 'PURCHASE',
                type: 'Purchase',
                typeName: 'Purchase',
                title: 'Option 4: Purchase (Customer Sells Phone for Cash)',
                typeLabel: 'Option 4 • Purchase (100% Cash Payout)',
                badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
                bannerBorder: 'border-amber-400 bg-amber-50/70',
                iconColor: 'text-amber-600',
                headline: exchangeVal > 0
                    ? `Shop Purchases Phone: Pays ৳${exchangeVal.toLocaleString()}`
                    : 'Purchase Phone for Cash',
                desc: 'No store device is selected. The shop purchases the phone directly from the customer for full cash payout.',
                exchangeVal,
                storeBasePrice: 0,
                rawDiscount: 0,
                discountAmount: 0,
                targetPrice: 0,
                hasStoreDevice: false,
                netDifference: -exchangeVal,
                customerDue: 0,
                shopRefund: exchangeVal,
                actualTransferred: actualPayout,
                existingSettled: purchaseSettledTotal,
                remainingBalance: remainingPayout,
                changeDue: 0
            };
        }

        const difference = roundMoney(targetPrice - exchangeVal);

        // ----------------------------------------------------
        // OPTION 1: EXCHANGE (Even value exchange / 1:1 Swap)
        // Trigger: Store device price == Customer phone valuation
        // ----------------------------------------------------
        if (difference === 0) {
            return {
                optionId: 1,
                key: 'EXCHANGE',
                type: 'Exchange',
                typeName: 'Exchange',
                title: 'Option 1: Exchange (1:1 Swap)',
                typeLabel: 'Option 1 • Exchange (Net ৳0)',
                badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
                bannerBorder: 'border-emerald-400 bg-emerald-50/70',
                iconColor: 'text-emerald-600',
                headline: 'Exchange (৳0 Net Balance)',
                desc: 'Customer phone exchange valuation exactly matches the store device price. Direct 1:1 swap with zero additional cash needed.',
                exchangeVal,
                storeBasePrice,
                rawDiscount,
                discountAmount,
                targetPrice,
                hasStoreDevice: true,
                netDifference: 0,
                customerDue: 0,
                shopRefund: 0,
                actualTransferred: 0,
                existingSettled: 0,
                remainingBalance: 0,
                changeDue: 0
            };
        }

        // ----------------------------------------------------
        // OPTION 2: PAY-IN (Customer pays extra money to get new phone)
        // Trigger: Store device price > Customer phone valuation
        // ----------------------------------------------------
        if (difference > 0) {
            const rawPaid = Math.max(0, Number(formData.customerPaidAmount) || 0);
            const maxInitialPaid = roundMoney(Math.max(0, difference - saleSettledTotal));
            const customerPaid = roundMoney(Math.min(maxInitialPaid, rawPaid));
            const remainingCustomerDue = roundMoney(Math.max(0, difference - customerPaid - saleSettledTotal));
            const changeDue = roundMoney(Math.max(0, rawPaid - maxInitialPaid));

            return {
                optionId: 2,
                key: 'PAY_IN',
                type: 'Pay-In',
                typeName: 'Pay-In',
                title: 'Option 2: Pay-In (Customer Pays Extra Money & Gets New Phone)',
                typeLabel: `Option 2 • Pay-In (+৳${difference.toLocaleString()})`,
                badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
                bannerBorder: 'border-emerald-400 bg-emerald-50/70',
                iconColor: 'text-emerald-600',
                headline: `Pay-In: Customer Pays +৳${difference.toLocaleString()}`,
                desc: 'Store phone costs more than old phone credit. Customer provides their old phone plus extra money (Pay-In) to complete the deal.',
                exchangeVal,
                storeBasePrice,
                rawDiscount,
                discountAmount,
                targetPrice,
                hasStoreDevice: true,
                netDifference: difference,
                customerDue: difference,
                shopRefund: 0,
                actualTransferred: customerPaid,
                existingSettled: saleSettledTotal,
                remainingBalance: remainingCustomerDue,
                changeDue
            };
        }

        // ----------------------------------------------------
        // OPTION 3: PAY-OUT (Customer sells old phone & gets new phone with extra money)
        // Trigger: Customer phone valuation > Store device price
        // ----------------------------------------------------
        const refundAmount = roundMoney(Math.abs(difference));
        const rawShopPaid = Math.max(0, Number(formData.shopPayoutAmount) || 0);
        const maxInitialPayout = roundMoney(Math.max(0, refundAmount - purchaseSettledTotal));
        const shopPaid = roundMoney(Math.min(maxInitialPayout, rawShopPaid));
        const remainingRefund = roundMoney(Math.max(0, refundAmount - shopPaid - purchaseSettledTotal));

        return {
            optionId: 3,
            key: 'PAY_OUT',
            type: 'Pay-Out',
            typeName: 'Pay-Out',
            title: 'Option 3: Pay-Out (Customer Gets New Phone + Extra Money)',
            typeLabel: `Option 3 • Pay-Out (৳${refundAmount.toLocaleString()})`,
            badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
            bannerBorder: 'border-emerald-400 bg-emerald-50/70',
            iconColor: 'text-emerald-600',
            headline: `Pay-Out: Shop Pays Customer ৳${refundAmount.toLocaleString()}`,
            desc: 'Old phone exchange is worth more than the store device. Customer receives the new phone PLUS extra money (Pay-Out) from the shop.',
            exchangeVal,
            storeBasePrice,
            rawDiscount,
            discountAmount,
            targetPrice,
            hasStoreDevice: true,
            netDifference: difference,
            customerDue: 0,
            shopRefund: refundAmount,
            actualTransferred: shopPaid,
            existingSettled: purchaseSettledTotal,
            remainingBalance: remainingRefund,
            changeDue: 0
        };
    })();

    // Total Investment (Valuation + Repair Cost)
    const totalInvestment = (Number(formData.exchangeValue) || 0) + (Number(formData.repairCost) || 0);

    // Device Condition Photos
    const handlePhoneFileChange = (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;

        const imageFiles = files.filter((f) => f.type.startsWith('image/'));
        const newItems = imageFiles.map((file, idx) => ({
            file,
            preview: URL.createObjectURL(file),
            name: file.name,
            size: (file.size / 1024 / 1024).toFixed(2) + ' MB',
            label: `Device Photo #${phoneImages.length + idx + 1}`
        }));

        setPhoneImages((prev) => [...prev, ...newItems]);
        if (phoneInputRef.current) phoneInputRef.current.value = '';
        toast.success(`Attached ${newItems.length} device photo(s)`);
    };

    const handleRemovePhoneImage = (index) => {
        setPhoneImages((prev) => {
            const target = prev[index];
            if (target?.preview?.startsWith('blob:')) URL.revokeObjectURL(target.preview);
            return prev.filter((_, i) => i !== index);
        });
    };

    const handleClearAllPhonePhotos = () => {
        phoneImages.forEach((img) => {
            if (img.preview?.startsWith('blob:')) URL.revokeObjectURL(img.preview);
        });
        setPhoneImages([]);
        compressedCache.current?.clear();
        if (phoneInputRef.current) phoneInputRef.current.value = '';
        toast.success('Removed all device photos');
    };

    // Reset Form
    const resetFormState = () => {
        phoneImages.forEach((img) => {
            if (img.preview?.startsWith('blob:')) URL.revokeObjectURL(img.preview);
        });
        setPhoneImages([]);
        compressedCache.current?.clear();
        if (phoneInputRef.current) phoneInputRef.current.value = '';
        setSelectedTargetProduct(null);
        setSelectedVariant(null);
        setSelectedTargetImei(null);
        setProductSearchInput('');
        setDebouncedProductSearch('');
        setSelectedProductCategory('');
        setFormData(initialFormState);
        setVariantSpecs(createDefaultVariantSpecs());
    };

    const handleReset = () => {
        if (isEditMode && editDefaults) {
            phoneImages.forEach((img) => {
                if (img.preview?.startsWith('blob:')) URL.revokeObjectURL(img.preview);
            });
            setPhoneImages(editDefaults.phoneImages);
            compressedCache.current?.clear();
            if (phoneInputRef.current) phoneInputRef.current.value = '';
            setSelectedTargetProduct(editDefaults.selectedTargetProduct);
            setSelectedVariant(editDefaults.selectedVariant);
            setSelectedTargetImei(editDefaults.selectedTargetImei);
            setProductSearchInput('');
            setDebouncedProductSearch('');
            setSelectedProductCategory('');
            setFormData(editDefaults.formData);
            setVariantSpecs(editDefaults.variantSpecs);
            setSaleSettlements(editDefaults.saleSettlements || []);
            setPurchaseSettlements(editDefaults.purchaseSettlements || []);
            toast.success('Reverted changes to saved exchange values');
            return;
        }
        resetFormState();
        toast.success('Form reset to default');
    };

    // Submit Handler
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        if (!formData.productName.trim()) {
            toast.error('Please enter the customer device name');
            return;
        }

        const seenSpecNames = new Set();
        for (const spec of variantSpecs) {
            const specName = String(spec.name || '').trim();
            const specVal = String(spec.value || '').trim();
            if (specVal && !specName) {
                toast.error('Please enter an attribute name for all filled variant specs');
                return;
            }
            if (specName && specVal) {
                const lower = specName.toLowerCase();
                if (seenSpecNames.has(lower)) {
                    toast.error(`Duplicate variant attribute "${specName}"`);
                    return;
                }
                seenSpecNames.add(lower);
            }
        }

        if (formData.exchangeValue === '' || Number(formData.exchangeValue) < 0) {
            toast.error('Please enter agreed old phone valuation (৳)');
            return;
        }

        if (!isInboundSold && !formData.isPendingRepair && (!formData.targetResalePrice || Number(formData.targetResalePrice) <= 0)) {
            toast.error('Please enter Target Resale Price for active stock (or check "Add as pending repair")');
            return;
        }

        if (formData.discountType === 'percent' && Number(formData.storeDiscount) > 100) {
            toast.error('Store device discount percentage cannot exceed 100%');
            return;
        }

        const variantImeis = Array.isArray(selectedVariant?.imeis) ? selectedVariant.imeis : [];
        if (selectedTargetProduct && (selectedTargetProduct.hasImei || variantImeis.length > 0) && !selectedTargetImei) {
            toast.error('Please select the IMEI of the store device being handed to the customer');
            return;
        }

        if (isEditMode) {
            for (const item of [...saleSettlements, ...purchaseSettlements]) {
                const amt = Number(item.amount);
                if (!Number.isFinite(amt) || amt <= 0) {
                    toast.error(`Installment ${item.paymentId} amount must be greater than ৳0 (or delete it).`);
                    return;
                }
            }
            if (saleSettlements.length > 0 && settlement.optionId !== 2) {
                toast.error('Customer installments exist — remove them first before switching away from Pay-In.');
                return;
            }
            if (saleSettledTotal > settlement.customerDue) {
                toast.error(`Customer installments total (৳${saleSettledTotal.toLocaleString()}) exceeds required customer due (৳${settlement.customerDue.toLocaleString()}).`);
                return;
            }
            if (purchaseSettlements.length > 0 && !(settlement.optionId === 3 || settlement.optionId === 4)) {
                toast.error('Shop payout installments exist — remove them first before switching deal type.');
                return;
            }
            if (purchaseSettledTotal > settlement.shopRefund) {
                toast.error(`Shop payout installments total (৳${purchaseSettledTotal.toLocaleString()}) exceeds required shop payout (৳${settlement.shopRefund.toLocaleString()}).`);
                return;
            }
        }

        setIsSubmitting(true);
        let toastId = null;

        try {
            // Compress only newly added phone photos (preserve existing saved Cloudinary URLs)
            const processedPhonePhotos = await Promise.all(
                phoneImages.map(async (img) => {
                    const file = img.file;
                    if (!file) {
                        return {
                            label: img.label,
                            fileName: img.name,
                            fileSize: img.size,
                            url: img.url || img.preview || '',
                            publicId: img.publicId || '',
                            isExisting: true
                        };
                    }

                    let compressedFile = compressedCache.current?.get(file);
                    if (!compressedFile) {
                        try {
                            const options = {
                                maxSizeMB: 0.3,
                                maxWidthOrHeight: 1200,
                                useWebWorker: true,
                                fileType: 'image/webp',
                                initialQuality: 0.8,
                            };
                            const compressed = await imageCompression(file, options);
                            compressedCache.current.set(file, compressed);
                            compressedFile = compressed;
                        } catch (err) {
                            console.warn('Compression fallback for:', file.name, err);
                            compressedCache.current.set(file, file);
                            compressedFile = file;
                        }
                    }

                    return {
                        label: img.label,
                        fileName: img.name,
                        fileSize: (compressedFile.size / 1024 / 1024).toFixed(2) + ' MB',
                        previewUrl: img.preview,
                        file: compressedFile,
                        isExisting: false
                    };
                })
            );

            // Upload newly attached images to Cloudinary
            let uploadedImageURLs = [];
            const filesToUpload = processedPhonePhotos.map((p) => p.file).filter(Boolean);
            if (filesToUpload.length > 0) {
                try {
                    toast.loading('Uploading images to Cloudinary...', { id: 'uploadToast' });
                    uploadedImageURLs = await upLoadImagesToCloudinary(filesToUpload);
                    toast.dismiss('uploadToast');
                } catch (err) {
                    toast.error('Failed to upload images to Cloudinary', { id: 'uploadToast' });
                    console.error('Cloudinary upload error:', err);
                    return;
                }
            }

            let uploadCursor = 0;
            const mergedPhotos = processedPhonePhotos.map((photo) => {
                if (photo.isExisting) {
                    return {
                        label: photo.label,
                        fileName: photo.fileName,
                        fileSize: photo.fileSize,
                        url: photo.url,
                        publicId: photo.publicId || ''
                    };
                }
                const uploaded = uploadedImageURLs[uploadCursor++] || {};
                return {
                    label: photo.label,
                    fileName: photo.fileName,
                    fileSize: photo.fileSize,
                    url: uploaded.url || '',
                    publicId: uploaded.publicId || ''
                };
            }).filter((p) => p.url);

            const currentProductStatus = isInboundSold
                ? (initialExchange?.deviceStatus || 'sold')
                : (formData.isPendingRepair ? 'pending_repair' : 'active');
            const payload = {
                ...formData,
                variant: computedVariantTitle === 'Standard' ? '' : computedVariantTitle,
                variantSpecs: activeVariantSpecs.map((s) => ({
                    name: s.name.trim(),
                    value: s.value.trim()
                })),
                variantTypes: activeVariantSpecs.map((s) => s.name.trim()),
                variantAttributes: activeVariantSpecs.map((s) => ({
                    name: s.name.trim(),
                    values: [s.value.trim()]
                })),
                category: formData.category || defaultSmartphoneCategoryId,
                batteryHealth: formData.batteryHealth ? Number(formData.batteryHealth) : null,
                exchangeValue: Number(formData.exchangeValue) || 0,
                storeDiscount: Number(formData.storeDiscount) || 0,
                targetResalePrice: Number(formData.targetResalePrice) || 0,
                repairCost: Number(formData.repairCost) || 0,
                customerPaidAmount: settlement.optionId === 2 ? settlement.actualTransferred : 0,
                shopPayoutAmount: (settlement.optionId === 3 || settlement.optionId === 4) ? settlement.actualTransferred : 0,
                status: currentProductStatus,
                isPendingRepair: isInboundSold ? false : Boolean(formData.isPendingRepair),
                settlementSummary: settlement,
                totalInvestment,
                targetProduct: selectedTargetProduct ? {
                    productId: selectedTargetProduct._id,
                    variantId: selectedVariant?.variantId || '',
                    name: selectedTargetProduct.name,
                    brand: selectedTargetProduct.brand,
                    model: selectedTargetProduct.model,
                    image: selectedTargetProduct.image,
                    variantTitle: selectedVariant?.title || 'Standard',
                    mrp: settlement.storeBasePrice,
                    discountType: formData.discountType,
                    discountValue: Number(formData.storeDiscount) || 0,
                    discountAmount: settlement.discountAmount,
                    finalPrice: settlement.targetPrice,
                    price: settlement.targetPrice,
                    barcode: selectedVariant?.barcode || '',
                    selectedImei: selectedTargetImei || null,
                    imeis: selectedTargetImei ? [selectedTargetImei] : []
                } : null,
                phonePhotos: mergedPhotos,
                images: mergedPhotos.map((p) => ({ url: p.url, publicId: p.publicId || '' })),
                ...(isEditMode
                    ? {
                        saleSettlements: saleSettlements.map((s) => ({
                            paymentId: s.paymentId,
                            method: s.method,
                            amount: roundMoney(Number(s.amount))
                        })),
                        purchaseSettlements: purchaseSettlements.map((s) => ({
                            paymentId: s.paymentId,
                            method: s.method,
                            amount: roundMoney(Number(s.amount))
                        }))
                    }
                    : {})
            };

            if (isEditMode) {
                toastId = toast.loading('Saving full exchange changes...');
                const { data: res } = await axiosInstance.put(`/exchanges/${initialExchange._id}/full`, payload);
                if (!res?.success) {
                    throw new Error(res?.message || 'Failed to update exchange');
                }
                toast.success(
                    res.exchangeNo ? `${res.message || 'Exchange updated'} (${res.exchangeNo})` : (res.message || 'Exchange updated successfully!'),
                    { id: toastId }
                );
                queryClient.invalidateQueries({ queryKey: ['products-for-exchange-target'] });
                queryClient.invalidateQueries({ queryKey: ['exchanges-list'] });
                queryClient.invalidateQueries({ queryKey: ['products'] });
                queryClient.invalidateQueries({ queryKey: ['exchange-details'] });
                queryClient.invalidateQueries({ queryKey: ['overview-dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['sales-report'] });
                router.push(`/all-exchange/${initialExchange._id}`);
            } else {
                toastId = toast.loading('Processing device exchange...');
                const { data: res } = await axiosInstance.post('/exchange', payload);
                if (!res?.success) {
                    throw new Error(res?.message || 'Exchange Failed');
                }
                toast.dismiss(toastId);
                queryClient.invalidateQueries({ queryKey: ['products-for-exchange-target'] });
                queryClient.invalidateQueries({ queryKey: ['exchanges-list'] });
                queryClient.invalidateQueries({ queryKey: ['products'] });
                queryClient.invalidateQueries({ queryKey: ['overview-dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['sales-report'] });
                resetFormState();
                const createdExchangeId =
                    res?.exchangeId ||
                    res?.insertedId ||
                    res?._id ||
                    res?.exchange?._id ||
                    res?.exchangeNo;
                showSwal({
                    title: 'Exchange Completed Successfully!',
                    text: res.exchangeNo
                        ? `Exchange ${res.exchangeNo} has been recorded and inventory updated.`
                        : (res.message || 'Inventory and exchange records have been updated.'),
                    icon: 'success',
                    showCancelButton: true,
                    confirmButtonText: 'View Exchange',
                    cancelButtonText: 'New Exchange',
                    confirmButtonColor: '#2563eb',
                    cancelButtonColor: '#64748b',
                    reverseButtons: true,
                    scrollbarPadding: false,
                    heightAuto: false,
                }).then((result) => {
                    if (result.isConfirmed) {
                        router.push(createdExchangeId ? `/all-exchange/${createdExchangeId}` : '/all-exchange');
                    }
                });
            }
        } catch (err) {
            if (toastId) {
                toast.error(err.response?.data?.message || err.message || 'Failed to process exchange', { id: toastId });
            } else {
                toast.error(err.response?.data?.message || err.message || 'Failed to process exchange');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="max-w-5xl mx-auto py-6 px-4 space-y-6">
            {/* Top Navigation & Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                    <Link
                        href={isEditMode ? `/all-exchange/${initialExchange._id}` : '/all-exchange'}
                        className="btn btn-sm btn-ghost p-1.5 hover:bg-slate-100 text-slate-700 rounded-xl"
                        title={isEditMode ? 'Back to exchange details' : 'Back to all exchanges'}
                    >
                        <ArrowLeft size={18} />
                    </Link>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                                {isEditMode ? 'Advanced Edit Exchange' : 'New Device Exchange'}
                            </h1>
                            {isEditMode ? (
                                <>
                                    <span className="badge badge-sm font-mono bg-blue-50 text-blue-700 border-blue-200 font-bold">
                                        {initialExchange.exchangeNo || initialExchange.invoiceNo}
                                    </span>
                                    <span className="badge badge-sm bg-slate-900 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 text-white font-semibold">
                                        Advanced Edit
                                    </span>
                                </>
                            ) : (
                                <span className="badge badge-sm bg-blue-600 text-white font-bold gap-1">
                                    <ArrowRightLeft size={11} /> Exchange
                                </span>
                            )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            {isEditMode
                                ? 'Modify full exchange details, photos, IMEIs, store device swap, or valuation.'
                                : 'Process customer device valuations, cash payouts, and store device exchanges.'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={handleReset}
                        className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl gap-1.5 cursor-pointer"
                    >
                        <RotateCcw size={14} />
                        <span>{isEditMode ? 'Revert Changes' : 'Reset Form'}</span>
                    </button>
                </div>
            </div>

            {/* Guardrail Banner in Full Edit Mode */}
            {isEditMode && (isInboundSold || hasOutboundReturn || hasExistingSettlements) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-900">
                    <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="font-bold">Protected Downstream Records</p>
                        <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                            {isInboundSold && (
                                <li>Inbound exchange device is already resold/removed — inbound IMEIs and Pending Repair status are locked.</li>
                            )}
                            {hasOutboundReturn && (
                                <li>Linked outbound sale already has a return — store device, pricing, valuation, and settlement payments are locked.</li>
                            )}
                            {hasExistingSettlements && (
                                <li>
                                    Recorded due installments (৳{roundMoney(saleSettledTotal + purchaseSettledTotal).toLocaleString()}) can be edited or removed in Section 5 below{hasOutboundReturn ? ' (locked due to return)' : ''}.
                                </li>
                            )}
                        </ul>
                    </div>
                </div>
            )}

            {/* Main Form */}
            <form onSubmit={handleSubmit} className="space-y-6">

                {/* ========================================================
                    CARD 1: DEVICE / PHONE SPECIFICATIONS & DUAL IMEI
                ======================================================== */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                                <Smartphone size={18} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">1. Customer Device Specifications</h2>
                                <p className="text-xs text-slate-500">Core device model, variant, condition grading, dual IMEI, and included accessories.</p>
                            </div>
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                            Customer Phone
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {/* Product Name */}
                        <div className="lg:col-span-2 flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Product Name <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                                <input
                                    required
                                    type="text"
                                    name="productName"
                                    value={formData.productName}
                                    onChange={handleChange}
                                    placeholder="e.g. iPhone 14 Pro Max / Google Pixel 8 Pro / Samsung Galaxy S23 Ultra"
                                    className="input w-full pl-9 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                                />
                                <Smartphone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>
                        </div>

                        {/* Brand */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Brand
                            </label>
                            <input
                                type="text"
                                name="brand"
                                value={formData.brand}
                                onChange={handleChange}
                                placeholder="e.g. Apple, Samsung, Google"
                                className="input w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                            />
                        </div>

                        {/* Model */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Model / Model Number
                            </label>
                            <input
                                type="text"
                                name="model"
                                value={formData.model}
                                onChange={handleChange}
                                placeholder="e.g. A2894 / SM-S918B"
                                className="input w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                            />
                        </div>

                        {/* Device Category */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Device Category <span className="text-rose-500">*</span>
                            </label>
                            <select
                                name="category"
                                disabled
                                value={formData.category || defaultSmartphoneCategoryId}
                                onChange={handleChange}
                                className="select w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 text-sm rounded-xl h-10 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            >
                                <option value="">Select Category</option>
                                {categoriesName.map((cat) => (
                                    <option key={cat._id} value={cat._id}>
                                        {cat.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Used Time */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Used Time <span className="text-slate-400 font-normal lowercase">(months)</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    min="0"
                                    max="240"
                                    name="usedTime"
                                    value={formData.usedTime}
                                    onChange={handleChange}
                                    placeholder="e.g. 8"
                                    className="input w-full pr-16 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10 font-semibold"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                    Months
                                </span>
                            </div>
                        </div>

                        {/* Battery Health */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Battery Health (%)
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    name="batteryHealth"
                                    value={formData.batteryHealth}
                                    onChange={handleChange}
                                    placeholder="e.g. 88"
                                    className="input w-full pl-9 pr-9 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                                />
                                <BatteryCharging size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">%</span>
                            </div>
                        </div>

                        {/* IMEI 1 */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                IMEI 1 (Primary Physical SIM)
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    name="imei1"
                                    disabled={isInboundSold}
                                    value={formData.imei1}
                                    onChange={handleChange}
                                    placeholder="15-digit primary IMEI"
                                    className="input w-full pl-9 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10 font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                                <Hash size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>
                        </div>

                        {/* IMEI 2 */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                IMEI 2 <span className="text-slate-400 font-normal lowercase">(eSIM / SIM 2)</span>
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    name="imei2"
                                    disabled={isInboundSold}
                                    value={formData.imei2}
                                    onChange={handleChange}
                                    placeholder="15-digit secondary IMEI"
                                    className="input w-full pl-9 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10 font-mono disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                                <Hash size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>
                        </div>
                    </div>

                    {/* Variant Specifications (Single-value attributes for catalog filtering) */}
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                    Variant Specifications
                                </label>
                                <p className="text-[11px] text-slate-500">
                                    Single-value attributes stored with the catalog schema for easy filtering.
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-md">
                                    Title: {computedVariantTitle}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleAddVariantSpec}
                                    className="btn btn-xs bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 hover:border-blue-300 rounded-lg gap-1 cursor-pointer"
                                >
                                    <Plus size={12} />
                                    <span>Add Spec</span>
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {variantSpecs.map((spec) => (
                                <div key={spec.id} className="flex flex-col gap-1.5">
                                    {spec.isDefault ? (
                                        <>
                                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                                {spec.name}
                                            </label>
                                            <input
                                                type="text"
                                                value={spec.value}
                                                onChange={(e) => handleVariantSpecChange(spec.id, 'value', e.target.value)}
                                                placeholder={spec.placeholder}
                                                className="input w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <div className="flex items-center justify-between gap-1">
                                                <input
                                                    type="text"
                                                    value={spec.name}
                                                    onChange={(e) => handleVariantSpecChange(spec.id, 'name', e.target.value)}
                                                    placeholder="Spec name (e.g. Region)"
                                                    className="text-xs font-semibold text-slate-700 uppercase tracking-wide bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none w-full py-0.5"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveVariantSpec(spec.id)}
                                                    className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer shrink-0"
                                                    title="Remove spec"
                                                >
                                                    <X size={13} />
                                                </button>
                                            </div>
                                            <input
                                                type="text"
                                                value={spec.value}
                                                onChange={(e) => handleVariantSpecChange(spec.id, 'value', e.target.value)}
                                                placeholder={spec.placeholder}
                                                className="input w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                                            />
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Condition Grading Selector */}
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                            Physical Condition Grading
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            {CONDITION_GRADES.map((grade) => {
                                const selected = formData.physicalGrade === grade.id;
                                return (
                                    <button
                                        key={grade.id}
                                        type="button"
                                        onClick={() => setFormData((prev) => ({ ...prev, physicalGrade: grade.id }))}
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${selected
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                            : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-xs">{grade.label}</span>
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                                                }`}>
                                                {grade.score}
                                            </span>
                                        </div>
                                        <p className={`text-[11px] mt-1.5 ${selected ? 'text-blue-100' : 'text-slate-400'}`}>
                                            {grade.desc}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Accessories Checkboxes */}
                    <div className="pt-2 border-t border-slate-100">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wide block mb-2">
                            Included Inclusions &amp; Accessories
                        </label>
                        <div className="flex flex-wrap gap-4">
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.box}
                                    onChange={() => handleAccessoryChange('box')}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Original Box</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.charger}
                                    onChange={() => handleAccessoryChange('charger')}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Original Charger / Cable</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.memo}
                                    onChange={() => handleAccessoryChange('memo')}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Purchase Memo / Cash Receipt</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* ========================================================
                    CARD 2: INSPECTION, DEFECTS & HARDWARE CHECKS
                ======================================================== */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                                <Wrench size={18} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">2. Technical &amp; Hardware Inspection</h2>
                                <p className="text-xs text-slate-500">Record defects, repaired parts, and warranty expiration.</p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-3">
                        {/* Device Issues Checkbox + Input */}
                        <div className={`p-4 rounded-xl border transition-all ${formData.hasDeviceIssues ? 'bg-rose-50/50 border-rose-200' : 'bg-slate-50/70 border-slate-200'
                            }`}>
                            <div className="flex items-center justify-between gap-3">
                                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={formData.hasDeviceIssues}
                                        onChange={() => handleToggle('hasDeviceIssues')}
                                        className="checkbox checkbox-sm checkbox-error rounded-md"
                                    />
                                    <div>
                                        <span className="text-sm font-semibold text-slate-800">Hardware Defects / Issues</span>
                                        <p className="text-xs text-slate-500">Check if device has active defects, display lines, or camera faults</p>
                                    </div>
                                </label>
                                <span className={`badge badge-sm font-semibold ${formData.hasDeviceIssues ? 'badge-error text-white' : 'badge-ghost text-slate-500'}`}>
                                    {formData.hasDeviceIssues ? 'Issues Found' : 'No Issues'}
                                </span>
                            </div>

                            {formData.hasDeviceIssues && (
                                <div className="mt-3 pt-3 border-t border-rose-200 space-y-2">
                                    <div className="flex flex-wrap gap-1.5">
                                        {COMMON_ISSUE_CHIPS.map((chip) => {
                                            const active = formData.deviceIssuesDetails.includes(chip);
                                            return (
                                                <button
                                                    key={chip}
                                                    type="button"
                                                    onClick={() => handleAddIssueChip(chip)}
                                                    className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-all cursor-pointer inline-flex items-center gap-1 ${active
                                                        ? 'bg-rose-600 text-white border-rose-600'
                                                        : 'bg-white text-slate-700 border-rose-200 hover:border-rose-400 hover:bg-rose-50'
                                                        }`}
                                                >
                                                    {active && <Check size={12} />}
                                                    <span>{chip}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <input
                                        type="text"
                                        name="deviceIssuesDetails"
                                        value={formData.deviceIssuesDetails}
                                        onChange={handleChange}
                                        placeholder="Detailed issues description..."
                                        className="input w-full bg-white border-rose-300 focus:border-rose-500 text-sm rounded-xl h-10"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Repair History */}
                        <div className={`p-4 rounded-xl border transition-all ${formData.hasRepairHistory ? 'bg-rose-50/50 border-rose-200' : 'bg-slate-50/70 border-slate-200'
                            }`}>
                            <div className="flex items-center justify-between gap-3">
                                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={formData.hasRepairHistory}
                                        onChange={() => handleToggle('hasRepairHistory')}
                                        className="checkbox checkbox-sm checkbox-error rounded-md"
                                    />
                                    <div>
                                        <span className="text-sm font-semibold text-slate-800">Past Repair History</span>
                                        <p className="text-xs text-slate-500">Screen replaced, battery changed, motherboard worked on</p>
                                    </div>
                                </label>
                                <span className={`badge badge-sm font-semibold ${formData.hasRepairHistory ? 'badge-error text-white' : 'badge-ghost text-slate-500'}`}>
                                    {formData.hasRepairHistory ? 'Serviced' : 'Original Factory'}
                                </span>
                            </div>

                            {formData.hasRepairHistory && (
                                <div className="mt-3 pt-3 border-t border-rose-200">
                                    <input
                                        type="text"
                                        name="repairHistoryDetails"
                                        value={formData.repairHistoryDetails}
                                        onChange={handleChange}
                                        placeholder="Describe what was repaired..."
                                        className="input w-full bg-white border-rose-300 focus:border-rose-500 text-sm rounded-xl h-10"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Device Condition Photos (Multiple Photos Allowed) */}
                        <div className="space-y-3 pt-3 border-t border-slate-100">
                            <div className="flex items-center justify-between">
                                <div>
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                                        <Camera size={15} className="text-blue-600" />
                                        <span>Device Condition Photos (Multiple Photos Allowed)</span>
                                    </label>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Capture photos of the device body condition (screen, back, edges, scratches) to avoid customer disputes.
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">
                                    <span className={`badge badge-sm font-semibold ${phoneImages.length > 0
                                        ? 'badge-success text-white'
                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                        }`}>
                                        {phoneImages.length === 0
                                            ? '0 Photos'
                                            : `${phoneImages.length} Photo${phoneImages.length > 1 ? 's' : ''} Uploaded`}
                                    </span>

                                    {phoneImages.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleClearAllPhonePhotos}
                                            className="text-xs text-rose-600 hover:text-rose-700 font-medium hover:underline cursor-pointer"
                                        >
                                            Clear All
                                        </button>
                                    )}
                                </div>
                            </div>

                            <input
                                ref={phoneInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={handlePhoneFileChange}
                                className="hidden"
                            />

                            {phoneImages.length === 0 ? (
                                /* Empty State Dropzone */
                                <div
                                    onClick={() => phoneInputRef.current?.click()}
                                    className="h-44 border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 rounded-2xl flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-all duration-150 group"
                                >
                                    <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 group-hover:border-blue-200 flex items-center justify-center text-slate-400 group-hover:text-blue-600 mb-2 transition-colors shadow-2xs">
                                        <Camera size={22} />
                                    </div>
                                    <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                        Upload Device Condition Photos
                                    </p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Select multiple images (front screen, back housing, camera lens, edges, dents). No count limit.
                                    </p>
                                </div>
                            ) : (
                                /* Uploaded Photos Grid + Add More Button */
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                                    {phoneImages.map((img, index) => (
                                        <div
                                            key={index}
                                            className="relative h-36 rounded-2xl border border-blue-200 bg-slate-900 overflow-hidden shadow-2xs group flex items-center justify-center"
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={img.preview}
                                                alt={img.label}
                                                className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
                                            />
                                            <div className="absolute top-2 left-2 flex items-center gap-1 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm">
                                                <Check size={11} />
                                                <span>#{index + 1}</span>
                                            </div>
                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenLightbox(img)}
                                                    className="btn btn-xs bg-white text-slate-800 hover:bg-slate-100 border-none rounded-lg gap-1"
                                                    title="View full image"
                                                >
                                                    <ZoomIn size={12} /> View
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemovePhoneImage(index)}
                                                    className="btn btn-xs bg-rose-600 text-white hover:bg-rose-700 border-none rounded-lg gap-1"
                                                    title="Remove photo"
                                                >
                                                    <X size={12} /> Remove
                                                </button>
                                            </div>
                                        </div>
                                    ))}

                                    {/* Add More Tile */}
                                    <div
                                        onClick={() => phoneInputRef.current?.click()}
                                        className="h-36 border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/20 hover:bg-blue-50/50 rounded-2xl flex flex-col items-center justify-center p-3 text-center cursor-pointer transition-all duration-150 group"
                                    >
                                        <div className="w-9 h-9 rounded-xl bg-white border border-blue-200 group-hover:border-blue-300 flex items-center justify-center text-blue-600 mb-1.5 transition-colors shadow-2xs">
                                            <Plus size={18} />
                                        </div>
                                        <p className="text-xs font-bold text-blue-700 group-hover:text-blue-900 transition-colors">
                                            Add More Photos
                                        </p>
                                        <p className="text-[10px] text-slate-400 mt-0.5">Click to upload</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ========================================================
                    CARD 3: SELLER KYC & NID DOCUMENTATION
                ======================================================== */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600 shrink-0">
                                <User size={18} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">3. Customer / Seller Legal Verification (KYC)</h2>
                                <p className="text-xs text-slate-500">Legal proof of ownership and National ID records for anti-theft compliance.</p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Seller Full Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                type="text"
                                name="sellerName"
                                value={formData.sellerName}
                                onChange={handleChange}
                                placeholder="e.g. Rahim Ahmed"
                                className="input w-full border-slate-300 text-sm rounded-xl h-10"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Seller Phone <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                type="tel"
                                name="sellerNumber"
                                value={formData.sellerNumber}
                                onChange={handleChange}
                                placeholder="017XX-XXXXXX"
                                className="input w-full border-slate-300 text-sm rounded-xl h-10 font-mono"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                NID Card Number
                            </label>
                            <input
                                type="text"
                                name="sellerNid"
                                value={formData.sellerNid}
                                onChange={handleChange}
                                placeholder="NID Number"
                                className="input w-full border-slate-300 text-sm rounded-xl h-10 font-mono"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Address
                            </label>
                            <input
                                type="text"
                                name="sellerAddress"
                                value={formData.sellerAddress}
                                onChange={handleChange}
                                placeholder="Area, City"
                                className="input w-full border-slate-300 text-sm rounded-xl h-10"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1">
                        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                            Notes / Remarks <span className="text-slate-400 font-normal lowercase">(optional)</span>
                        </label>
                        <input
                            type="text"
                            name="notes"
                            value={formData.notes}
                            onChange={handleChange}
                            placeholder="Any additional notes about the customer or exchange..."
                            className="input w-full border-slate-300 text-sm rounded-xl h-10"
                        />
                    </div>
                </div>

                {/* ========================================================
                    CARD 4: SELECT EXCHANGE TARGET PRODUCT (STORE INVENTORY)
                ======================================================== */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                                <ShoppingBag size={18} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">4. Select Exchange Target Product</h2>
                                <p className="text-xs text-slate-500">
                                    Search and select the store catalog phone/device the customer wants to receive in exchange.
                                </p>
                            </div>
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                            Store Inventory
                        </span>
                    </div>

                    {/* If a product is already selected: Show Clean Selected Card */}
                    {selectedTargetProduct ? (
                        <div className="rounded-2xl border-2 border-blue-500 bg-blue-50/30 p-4 sm:p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-blue-100">
                                <div className="flex items-center gap-3">
                                    <div className="w-16 h-16 rounded-xl bg-white border border-blue-200 shadow-2xs flex items-center justify-center overflow-hidden shrink-0">
                                        {selectedTargetProduct.image ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                                src={customizeImageWidth(selectedTargetProduct.image, 128)}
                                                alt={selectedTargetProduct.name}
                                                className="w-full h-full object-contain p-1"
                                            />
                                        ) : (
                                            <Smartphone size={28} className="text-blue-400" />
                                        )}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="badge badge-xs bg-blue-600 text-white font-bold uppercase">
                                                Selected Device
                                            </span>
                                            {selectedTargetProduct.brand && (
                                                <span className="text-xs font-semibold text-slate-500">
                                                    {selectedTargetProduct.brand} {selectedTargetProduct.model ? `• ${selectedTargetProduct.model}` : ''}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-base font-bold text-slate-900 mt-0.5">
                                            {selectedTargetProduct.name}
                                        </h3>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${getProductStock(selectedTargetProduct) > 0
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-rose-100 text-rose-800'
                                                }`}>
                                                {getProductStock(selectedTargetProduct) > 0
                                                    ? `${getProductStock(selectedTargetProduct)} units in stock`
                                                    : 'Out of stock'}
                                            </span>
                                            {selectedVariant && (
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs font-mono font-bold text-blue-700 bg-white px-2 py-0.5 rounded-md border border-blue-200 inline-flex items-center gap-0.5">
                                                        MRP: <BangladeshiTaka size={12} className="shrink-0" />{Number(selectedVariant.mrp || selectedVariant.retailPrice || 0).toLocaleString()}
                                                    </span>
                                                    {settlement.discountAmount > 0 && (
                                                        <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 inline-flex items-center gap-0.5">
                                                            Net: <BangladeshiTaka size={11} className="shrink-0" />{settlement.targetPrice.toLocaleString()} (-<BangladeshiTaka size={10} className="shrink-0" />{settlement.discountAmount.toLocaleString()})
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    disabled={hasOutboundReturn}
                                    onClick={handleClearTargetProduct}
                                    className="btn btn-sm bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-300 hover:border-rose-300 rounded-xl gap-1.5 cursor-pointer text-xs shrink-0 self-end sm:self-auto disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <RotateCcw size={13} />
                                    <span>Change Product</span>
                                </button>
                            </div>

                            {/* Variant Selection if available */}
                            {Array.isArray(selectedTargetProduct.variants) && selectedTargetProduct.variants.length > 0 && (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center justify-between">
                                        <span>Select Variant (Color / Storage / Specs):</span>
                                        <span className="text-slate-400 font-normal lowercase text-[11px]">
                                            {selectedTargetProduct.variants.length} variant(s) available
                                        </span>
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {selectedTargetProduct.variants.map((v, i) => {
                                            const isCurrent = selectedVariant?.variantId
                                                ? selectedVariant.variantId === v.variantId
                                                : selectedVariant?.title === v.title;
                                            const isVariantOutOfStock = (Number(v.quantity) || 0) <= 0;
                                            return (
                                                <button
                                                    key={v.variantId || i}
                                                    type="button"
                                                    disabled={isVariantOutOfStock || hasOutboundReturn}
                                                    onClick={() => handleSelectVariant(v)}
                                                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${isVariantOutOfStock
                                                        ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed'
                                                        : isCurrent
                                                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs cursor-pointer'
                                                            : 'bg-white text-slate-800 border-blue-200 hover:border-blue-400 hover:bg-blue-50/50 cursor-pointer'
                                                        }`}
                                                >
                                                    <div className="flex items-center justify-between gap-1">
                                                        <span className="font-bold text-xs line-clamp-1">{v.title}</span>
                                                        {isCurrent && <Check size={14} className="shrink-0 text-white" />}
                                                    </div>
                                                    <div className="flex items-center justify-between mt-1 text-[11px]">
                                                        <span className={`${isCurrent ? 'text-blue-100 font-bold' : 'text-blue-600 font-bold'} inline-flex items-center gap-0.5`}>
                                                            MRP <BangladeshiTaka size={11} className="shrink-0" />{Number(v.mrp || v.retailPrice || 0).toLocaleString()}
                                                        </span>
                                                        <span className={isCurrent ? 'text-white/80' : 'text-slate-400'}>
                                                            {v.quantity || 0} in stock
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Outbound Store Device IMEI Selection */}
                            {selectedTargetProduct && (selectedTargetProduct.hasImei || (Array.isArray(selectedVariant?.imeis) && selectedVariant.imeis.length > 0)) && (
                                <div className="mt-3 pt-3 border-t border-blue-200/70">
                                    <label className="block text-[11px] font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
                                        Select Store Device IMEI <span className="text-red-500">*</span>
                                    </label>
                                    {Array.isArray(selectedVariant?.imeis) && selectedVariant.imeis.length > 0 ? (
                                        <select
                                            disabled={hasOutboundReturn}
                                            value={selectedTargetImei ? getImeiValue(selectedTargetImei) : ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                const matched = selectedVariant.imeis.find((im) => getImeiValue(im) === val) || null;
                                                setSelectedTargetImei(matched);
                                            }}
                                            className="w-full select px-3 py-2 text-xs font-mono bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-gray-800 disabled:bg-slate-100 disabled:cursor-not-allowed"
                                        >
                                            <option value="">-- Choose IMEI handed to customer --</option>
                                            {selectedVariant.imeis.map((im, idx) => {
                                                const imei1 = getImeiValue(im);
                                                const imei2 = typeof im === 'object' && im !== null ? im.imei2 : '';
                                                return (
                                                    <option key={imei1 || idx} value={imei1}>
                                                        {imei1}{imei2 ? ` / ${imei2}` : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>
                                    ) : (
                                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                            No available IMEIs found for this variant.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : (
                        /* Product Search & Selection Mode */
                        <div className="space-y-4">
                            {isEditMode && editDefaults?.selectedTargetProduct && !hasOutboundReturn && (
                                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
                                    <span className="text-blue-900 font-medium">
                                        Original store device:{' '}
                                        <strong className="font-bold">{editDefaults.selectedTargetProduct.name}</strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedTargetProduct(editDefaults.selectedTargetProduct);
                                            setSelectedVariant(editDefaults.selectedVariant);
                                            setSelectedTargetImei(editDefaults.selectedTargetImei);
                                        }}
                                        className="btn btn-xs bg-white hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-300 rounded-lg gap-1 cursor-pointer"
                                    >
                                        <RotateCcw size={12} />
                                        <span>Restore Original Store Device</span>
                                    </button>
                                </div>
                            )}

                            {/* Search Bar & Category Filter */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                <div className="relative flex-1">
                                    <input
                                        type="text"
                                        value={productSearchInput}
                                        onChange={handleProductSearchChange}
                                        placeholder="Search store inventory by phone name, brand, model, barcode, or IMEI..."
                                        className="input w-full pl-9 pr-9 border-slate-300 focus:border-blue-500 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm rounded-xl h-10"
                                    />
                                    {isFetchingCatalog ? (
                                        <span className="loading loading-spinner loading-xs text-blue-600 absolute left-3 top-1/2 -translate-y-1/2"></span>
                                    ) : (
                                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    )}
                                    {productSearchInput && (
                                        <button
                                            type="button"
                                            onClick={handleClearProductSearch}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                {/* Category Filter */}
                                <div className="w-full sm:w-48 shrink-0">
                                    <select
                                        value={selectedProductCategory}
                                        onChange={(e) => setSelectedProductCategory(e.target.value)}
                                        className="select select-sm w-full border-slate-300 focus:border-blue-500 focus:outline-none text-slate-800 text-xs rounded-xl h-10"
                                    >
                                        <option value="">All Categories</option>
                                        {categoriesName.map((cat) => (
                                            <option key={cat._id} value={cat._id}>
                                                {cat.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Initial Loading State (only shown when no products are loaded yet) */}
                            {isLoadingCatalog && catalogProducts.length === 0 && (
                                <div className="flex items-center justify-center py-8 text-slate-400 gap-2">
                                    <span className="loading loading-spinner loading-sm text-blue-600"></span>
                                    <span className="text-xs">Searching store catalog...</span>
                                </div>
                            )}

                            {/* Error State */}
                            {isCatalogError && (
                                <div className="p-6 text-center border border-dashed border-rose-200 rounded-xl bg-rose-50/50">
                                    <Package size={28} className="mx-auto text-rose-300 mb-1.5" />
                                    <p className="text-xs font-semibold text-rose-700">Unable to connect to store catalog</p>
                                    <p className="text-[11px] text-rose-500 mt-0.5">
                                        Please make sure the inventory backend server is running.
                                    </p>
                                </div>
                            )}

                            {/* Results Grid - Empty */}
                            {!isLoadingCatalog && !isCatalogError && displayCatalogProducts.length === 0 && (
                                <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                                    <Package size={28} className="mx-auto text-slate-300 mb-1.5" />
                                    <p className="text-xs font-semibold text-slate-700">No store products found</p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Try adjusting your search query or category filter.
                                    </p>
                                </div>
                            )}

                            {!isLoadingCatalog && displayCatalogProducts.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {displayCatalogProducts.map((prod) => {
                                        const minPrice = prod.variants?.length
                                            ? Math.min(...prod.variants.map((v) => Number(v.mrp || v.retailPrice || 0)))
                                            : 0;
                                        const totalStock = getProductStock(prod);
                                        const isOutOfStock = totalStock <= 0;

                                        return (
                                            <div
                                                key={prod._id}
                                                className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between bg-white ${isOutOfStock
                                                    ? 'border-slate-200 opacity-60'
                                                    : 'border-slate-200 hover:border-blue-300 hover:shadow-xs'
                                                    }`}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <div className="w-14 h-14 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                                                        {prod.image ? (
                                                            /* eslint-disable-next-line @next/next/no-img-element */
                                                            <img
                                                                src={customizeImageWidth(prod.image, 112)}
                                                                alt={prod.name}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <Smartphone size={22} className="text-slate-400" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5">
                                                            {prod.brand && (
                                                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide truncate">
                                                                    {prod.brand}
                                                                </span>
                                                            )}
                                                            {prod.model && (
                                                                <span className="text-[10px] text-slate-400 truncate">
                                                                    • {prod.model}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <h4 className="text-xs font-bold text-slate-900 truncate" title={prod.name}>
                                                            {prod.name}
                                                        </h4>
                                                        <div className="flex items-center justify-between mt-1.5">
                                                            <span className="text-xs font-bold text-blue-600 font-mono inline-flex items-center gap-0.5">
                                                                MRP <BangladeshiTaka size={11} className="shrink-0" />{minPrice.toLocaleString()}
                                                            </span>
                                                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${isOutOfStock ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                                                                }`}>
                                                                {isOutOfStock ? 'Out of stock' : `${totalStock} in stock`}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={isOutOfStock}
                                                    onClick={() => handleSelectTargetProduct(prod)}
                                                    className={`mt-3 btn btn-xs w-full rounded-lg font-semibold transition-colors gap-1 ${isOutOfStock
                                                        ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                                        : 'bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 hover:border-blue-600 cursor-pointer'
                                                        }`}
                                                >
                                                    {isOutOfStock ? (
                                                        <span>Out of Stock</span>
                                                    ) : (
                                                        <>
                                                            <Check size={12} />
                                                            <span>Select Device</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* ========================================================
                    CARD 5: VALUATION & FINANCIAL SETTLEMENT
                ======================================================== */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
                    <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                                <BangladeshiTaka size={18} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">5. Valuation &amp; Financial Settlement</h2>
                                <p className="text-xs text-slate-500">
                                    Enter pricing inputs below. The transaction settlement updates automatically in real-time.
                                </p>
                            </div>
                        </div>

                        <div className="text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl self-start sm:self-auto">
                            Type : <span className="font-bold text-slate-900">{settlement.type || settlement.typeName}</span>
                        </div>
                    </div>

                    {/* NUMERICAL INPUT FIELDS (The drivers of automatic detection) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Left Side: Pricing Inputs */}
                        <div className="space-y-4">
                            {/* Input 1: Old Phone Valuation */}
                            <div>
                                <label className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center justify-between">
                                    <span>Old Phone Valuation <span className="text-rose-500">*</span></span>
                                    <span className="text-blue-600 lowercase font-normal text-[11px]">what shop pays</span>
                                </label>
                                <div className="relative mt-1">
                                    <input
                                        required
                                        type="number"
                                        min="0"
                                        step="any"
                                        name="exchangeValue"
                                        disabled={hasOutboundReturn}
                                        value={formData.exchangeValue}
                                        onChange={handleChange}
                                        placeholder="e.g. 50000"
                                        className="input w-full pl-8 bg-white border-slate-300 focus:border-blue-500 text-slate-900 text-base rounded-xl h-11 font-bold disabled:bg-slate-100 disabled:cursor-not-allowed"
                                    />
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                                        <BangladeshiTaka size={15} />
                                    </span>
                                </div>
                                <span className="text-[11px] text-slate-500 mt-1 block">
                                    The credit value or cash offered to the customer for their device.
                                </span>
                            </div>

                            {/* Store Device Price (MRP) & Discount Option */}
                            {selectedTargetProduct ? (
                                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50/70 border border-slate-200">
                                    <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 shadow-2xs">
                                        <div className="min-w-0 pr-3">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                                Store Device (MRP)
                                            </span>
                                            <p className="text-xs font-bold text-slate-900 truncate mt-0.5">
                                                {selectedTargetProduct.name}
                                            </p>
                                            {selectedVariant && (
                                                <p className="text-[11px] text-slate-500 font-medium">
                                                    Variant: {selectedVariant.title || selectedVariant.sku || 'Standard'}
                                                </p>
                                            )}
                                        </div>
                                        <div className="text-right shrink-0">
                                            <span className="text-base font-extrabold text-slate-900 inline-flex items-center">
                                                <BangladeshiTaka size={15} className="shrink-0" />{settlement.storeBasePrice.toLocaleString()}
                                            </span>
                                            <span className="text-[10px] text-slate-400 block font-medium">Official MRP</span>
                                        </div>
                                    </div>

                                    {/* Discount Option on Store Device */}
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                                                Store Device Discount
                                            </label>
                                            <div className="flex items-center gap-1 bg-white border border-slate-200 p-0.5 rounded-lg text-xs">
                                                <button
                                                    type="button"
                                                    disabled={hasOutboundReturn}
                                                    onClick={() => setFormData((prev) => ({ ...prev, discountType: 'flat' }))}
                                                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${formData.discountType === 'flat'
                                                        ? 'bg-blue-600 text-white shadow-2xs'
                                                        : 'text-slate-600 hover:text-slate-900'
                                                        }`}
                                                >
                                                    <span className="inline-flex items-center gap-0.5"><BangladeshiTaka size={11} className="shrink-0" /> Flat</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={hasOutboundReturn}
                                                    onClick={() => setFormData((prev) => ({
                                                        ...prev,
                                                        discountType: 'percent',
                                                        storeDiscount: prev.storeDiscount !== '' && Number(prev.storeDiscount) > 100 ? '100' : prev.storeDiscount
                                                    }))}
                                                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${formData.discountType === 'percent'
                                                        ? 'bg-blue-600 text-white shadow-2xs'
                                                        : 'text-slate-600 hover:text-slate-900'
                                                        }`}
                                                >
                                                    % Percent
                                                </button>
                                            </div>
                                        </div>
                                        <div className="relative mt-1">
                                            <input
                                                type="number"
                                                min="0"
                                                max={formData.discountType === 'percent' ? 100 : undefined}
                                                step="any"
                                                name="storeDiscount"
                                                disabled={hasOutboundReturn}
                                                value={formData.storeDiscount}
                                                onChange={handleChange}
                                                placeholder={formData.discountType === 'percent' ? 'e.g. 5%' : 'e.g. 2000'}
                                                className="input w-full pl-8 bg-white border-slate-300 focus:border-blue-500 text-slate-900 text-sm rounded-xl h-10 font-semibold disabled:bg-slate-100 disabled:cursor-not-allowed"
                                            />
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                                {formData.discountType === 'percent' ? '%' : <BangladeshiTaka size={13} className="shrink-0" />}
                                            </span>
                                        </div>
                                        {settlement.discountAmount > 0 && (
                                            <div className="flex items-center justify-between mt-1.5 text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 font-semibold">
                                                <span className="inline-flex items-center gap-0.5">Discount Applied: -<BangladeshiTaka size={11} className="shrink-0" />{settlement.discountAmount.toLocaleString()}</span>
                                                <span className="text-slate-900 inline-flex items-center gap-0.5">Net Device Price: <BangladeshiTaka size={11} className="shrink-0" />{settlement.targetPrice.toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-3.5 rounded-xl bg-slate-50/70 border border-dashed border-slate-200 text-center">
                                    <p className="text-xs font-semibold text-slate-600">
                                        No Store Device Selected
                                    </p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Transaction is running as Direct Purchase (Option 4: 100% full cash payout to customer). To exchange with a store phone, select one in Step 4.
                                    </p>
                                </div>
                            )}

                            {/* Inputs 3 & 4: Repair Cost & Target Resale */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center justify-between">
                                        <span className="inline-flex items-center gap-0.5">Est. Repair Cost (<BangladeshiTaka size={10} className="shrink-0" />)</span>
                                        <span className="text-slate-400 font-normal text-[11px] lowercase">(optional)</span>
                                    </label>
                                    <div className="relative mt-1">
                                        <input
                                            type="number"
                                            min="0"
                                            step="any"
                                            name="repairCost"
                                            value={formData.repairCost}
                                            onChange={handleChange}
                                            placeholder="0.00"
                                            className="input w-full pl-8 bg-white border-slate-300 text-sm rounded-xl h-10"
                                        />
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                                            <BangladeshiTaka size={14} className="shrink-0" />
                                        </span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center justify-between">
                                        <span className="inline-flex items-center gap-0.5">
                                            <span>Target Resale Price</span>
                                            <span className="inline-flex items-center text-slate-400 font-normal">(<BangladeshiTaka size={10} className="shrink-0" />)</span>
                                            {!formData.isPendingRepair && <span className="text-rose-500 font-bold">*</span>}
                                        </span>
                                        {formData.isPendingRepair && (
                                            <span className="text-slate-400 font-normal text-[11px] lowercase">(optional)</span>
                                        )}
                                    </label>
                                    <div className="relative mt-1">
                                        <input
                                            type="number"
                                            min="0"
                                            step="any"
                                            name="targetResalePrice"
                                            value={formData.targetResalePrice}
                                            onChange={handleChange}
                                            required={!formData.isPendingRepair}
                                            placeholder="e.g. 58000"
                                            className="input w-full pl-8 bg-white border-slate-300 text-sm rounded-xl h-10 font-semibold"
                                        />
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                                            <BangladeshiTaka size={14} className="shrink-0" />
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Dynamic Financial Balance Summary */}
                        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between space-y-3">
                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between items-center text-slate-600 pb-1.5 border-b border-slate-100">
                                    <span>Store Device MRP:</span>
                                    <span className="font-mono font-bold text-slate-900 inline-flex items-center">
                                        <BangladeshiTaka size={12} className="shrink-0" />{settlement.storeBasePrice.toLocaleString()}
                                    </span>
                                </div>
                                {settlement.discountAmount > 0 && (
                                    <div className="flex justify-between items-center text-rose-600 pb-1.5 border-b border-slate-100">
                                        <span>Store Discount ({formData.discountType === 'percent' ? `${formData.storeDiscount}%` : 'Flat'}):</span>
                                        <span className="font-mono font-bold inline-flex items-center">
                                            -<BangladeshiTaka size={12} className="shrink-0" />{settlement.discountAmount.toLocaleString()}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between items-center text-slate-700 pb-1.5 border-b border-slate-100 font-semibold">
                                    <span>Net Store Device Price:</span>
                                    <span className="font-mono font-bold text-slate-900 inline-flex items-center">
                                        <BangladeshiTaka size={12} className="shrink-0" />{settlement.targetPrice.toLocaleString()}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-100">
                                    <span>Customer Phone Valuation:</span>
                                    <span className="font-mono font-bold text-rose-600 inline-flex items-center">
                                        -<BangladeshiTaka size={12} className="shrink-0" />{settlement.exchangeVal.toLocaleString()}
                                    </span>
                                </div>

                                {/* Dynamic Net Math Line */}
                                <div className="flex justify-between items-center pt-1.5 text-sm font-bold">
                                    {settlement.optionId === 1 && (
                                        <>
                                            <span className="text-emerald-700">Net Due:</span>
                                            <span className="text-emerald-700 font-mono text-base inline-flex items-center"><BangladeshiTaka size={14} className="shrink-0" />0 (Even Swap)</span>
                                        </>
                                    )}
                                    {settlement.optionId === 2 && (
                                        <>
                                            <span className="text-emerald-700">Customer To Pay:</span>
                                            <span className="text-emerald-700 font-mono text-base inline-flex items-center">+<BangladeshiTaka size={14} className="shrink-0" />{settlement.customerDue.toLocaleString()}</span>
                                        </>
                                    )}
                                    {settlement.optionId === 3 && (
                                        <>
                                            <span className="text-rose-700">Shop Pay-Out to Customer:</span>
                                            <span className="text-rose-600 font-mono text-base inline-flex items-center">-<BangladeshiTaka size={14} className="shrink-0" />{settlement.shopRefund.toLocaleString()}</span>
                                        </>
                                    )}
                                    {settlement.optionId === 4 && (
                                        <>
                                            <span className="text-rose-700">Purchase Cash Payout:</span>
                                            <span className="text-rose-600 font-mono text-base inline-flex items-center"><BangladeshiTaka size={14} className="shrink-0" />{settlement.shopRefund.toLocaleString()}</span>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Total Investment Display */}
                            {totalInvestment > 0 && (
                                <div className="pt-2.5 border-t border-slate-100 text-[11px] flex items-center justify-between text-slate-500">
                                    <span>Total Investment (Cost to Shop):</span>
                                    <span className="font-mono font-bold text-slate-900 inline-flex items-center">
                                        <BangladeshiTaka size={11} className="shrink-0" />{totalInvestment.toLocaleString()}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* DYNAMIC SETTLEMENT PAYMENT CONTROLS */}
                    {settlement.optionId !== 1 && (() => {
                        const maxCashAllowed = roundMoney(
                            Math.max(0, (settlement.optionId === 2 ? settlement.customerDue : settlement.shopRefund) - (settlement.existingSettled || 0))
                        );
                        const rawCashField = settlement.optionId === 2 ? formData.customerPaidAmount : formData.shopPayoutAmount;
                        const displayedCashValue = rawCashField !== '' && Number(rawCashField) > maxCashAllowed
                            ? String(maxCashAllowed)
                            : rawCashField;

                        return (
                        <div className="pt-4 border-t border-slate-200/80 bg-white/80 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                            <div>
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                    {settlement.optionId === 2 ? 'Customer Payment Method' : 'Shop Pay-Out Method'}
                                </label>
                                <select
                                    name="paymentMethod"
                                    disabled={hasOutboundReturn}
                                    value={formData.paymentMethod}
                                    onChange={handleChange}
                                    className="select select-sm w-full bg-white border-slate-300 rounded-xl h-10 text-xs mt-1 disabled:bg-slate-100 disabled:cursor-not-allowed"
                                >
                                    <option value="Cash">Cash </option>
                                    <option value="bKash">bKash</option>
                                    <option value="Nagad">Nagad</option>
                                    <option value="Card">Card </option>
                                    <option value="Bank Transfer">Bank</option>
                                    <option value="Others">Others</option>
                                </select>
                            </div>

                            <div>
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wide inline-flex items-center gap-0.5">
                                        <span>{settlement.optionId === 2 ? 'Cash Handed by Customer' : 'Cash Handed to Customer'}</span>
                                        <span className="inline-flex items-center">(<BangladeshiTaka size={10} className="shrink-0" />)</span>
                                    </label>
                                    <span className="text-[10px] text-slate-400 font-semibold">
                                        Max: ৳{maxCashAllowed.toLocaleString()}
                                    </span>
                                </div>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    max={maxCashAllowed}
                                    disabled={hasOutboundReturn}
                                    name={settlement.optionId === 2 ? 'customerPaidAmount' : 'shopPayoutAmount'}
                                    value={displayedCashValue}
                                    onChange={handleChange}
                                    placeholder="0"
                                    className="input w-full bg-white border-slate-300 text-sm rounded-xl h-10 font-bold mt-1 disabled:bg-slate-100 disabled:cursor-not-allowed"
                                />
                            </div>

                            <div className="flex flex-col justify-end space-y-1.5">
                                {settlement.existingSettled > 0 && (
                                    <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                                        Recorded installments: ৳{settlement.existingSettled.toLocaleString()}
                                    </div>
                                )}
                                <div className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                    <span className="font-bold text-slate-700">Settlement Status: </span>
                                    {settlement.remainingBalance === 0 ? (
                                        <span className="text-emerald-600 font-bold">Fully Settled</span>
                                    ) : (
                                        <span className="text-rose-600 font-bold inline-flex items-center">
                                            <BangladeshiTaka size={12} className="shrink-0" />{settlement.remainingBalance.toLocaleString()} Due / Unsettled
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                        );
                    })()}

                    {/* ADMIN: EDIT / DELETE RECORDED INSTALLMENTS */}
                    {isEditMode && hadOriginalSettlements && (() => {
                        const isSettlementsModified =
                            JSON.stringify(saleSettlements.map((s) => ({ id: s.paymentId, m: s.method, a: s.amount }))) !==
                            JSON.stringify((editDefaults?.saleSettlements || []).map((s) => ({ id: s.paymentId, m: s.method, a: s.amount }))) ||
                            JSON.stringify(purchaseSettlements.map((s) => ({ id: s.paymentId, m: s.method, a: s.amount }))) !==
                            JSON.stringify((editDefaults?.purchaseSettlements || []).map((s) => ({ id: s.paymentId, m: s.method, a: s.amount })));

                        const allRows = [
                            ...saleSettlements.map((item) => ({ ...item, kind: 'sale', partyLabel: 'Customer Receipt' })),
                            ...purchaseSettlements.map((item) => ({ ...item, kind: 'purchase', partyLabel: 'Shop Payout' }))
                        ];
                        const combinedSettled = roundMoney(saleSettledTotal + purchaseSettledTotal);
                        const saleOver = saleSettlements.length > 0 && (settlement.optionId !== 2 || saleSettledTotal > settlement.customerDue);
                        const purchaseOver = purchaseSettlements.length > 0 && (!(settlement.optionId === 3 || settlement.optionId === 4) || purchaseSettledTotal > settlement.shopRefund);

                        const formatTxDate = (dt) => {
                            if (!dt) return '—';
                            try {
                                return new Date(dt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                            } catch {
                                return String(dt);
                            }
                        };

                        return (
                            <div className="pt-4 border-t border-slate-200/80 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                                            <span>Recorded Installments (Admin)</span>
                                            <span className="badge badge-xs bg-blue-50 text-blue-700 border-blue-200 font-mono">
                                                {allRows.length} • ৳{combinedSettled.toLocaleString()}
                                            </span>
                                        </h3>
                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                            Edit payment method/amount or delete mistaken due settlements. Remaining due recalculates on save.
                                        </p>
                                    </div>
                                    {isSettlementsModified && !hasOutboundReturn && (
                                        <button
                                            type="button"
                                            onClick={handleRestoreSettlements}
                                            className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg gap-1 cursor-pointer"
                                        >
                                            <RotateCcw size={11} />
                                            <span>Restore Original</span>
                                        </button>
                                    )}
                                </div>

                                {(saleOver || purchaseOver) && (
                                    <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-medium">
                                        {saleOver
                                            ? `Customer installments (৳${saleSettledTotal.toLocaleString()}) exceed the current Pay-In balance (৳${settlement.customerDue.toLocaleString()}). Reduce or delete an installment before saving.`
                                            : `Shop payout installments (৳${purchaseSettledTotal.toLocaleString()}) exceed the current payout balance (৳${settlement.shopRefund.toLocaleString()}). Reduce or delete an installment before saving.`}
                                    </div>
                                )}

                                {allRows.length === 0 ? (
                                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                                        All recorded installments removed. Click <strong>Save Full Changes</strong> to apply or <strong>Restore Original</strong> to undo.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {allRows.map((row) => (
                                            <div
                                                key={`${row.kind}-${row.paymentId}`}
                                                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-slate-50/80 border border-slate-200 rounded-xl p-2.5"
                                            >
                                                <div className="sm:col-span-4 flex items-center justify-between sm:justify-start gap-2 min-w-0">
                                                    <span className="font-mono text-[11px] font-bold bg-white border border-slate-200 text-slate-800 px-2 py-0.5 rounded-md shrink-0">
                                                        {row.paymentId}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <span className="text-[11px] font-semibold text-slate-700 block truncate">
                                                            {row.partyLabel}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400 block">
                                                            {formatTxDate(row.date)}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="sm:col-span-3">
                                                    <select
                                                        disabled={hasOutboundReturn}
                                                        value={row.method}
                                                        onChange={(e) => handleUpdateSettlement(row.kind, row.paymentId, 'method', e.target.value)}
                                                        className="select select-xs h-8 w-full bg-white border-slate-300 rounded-lg text-xs text-slate-800 disabled:bg-slate-100 disabled:cursor-not-allowed"
                                                    >
                                                        {VALID_CASH_METHODS.map((m) => (
                                                            <option key={m} value={m}>{m}</option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div className="sm:col-span-4 relative">
                                                    <input
                                                        type="number"
                                                        min="0.01"
                                                        step="any"
                                                        disabled={hasOutboundReturn}
                                                        value={row.amount}
                                                        onChange={(e) => handleUpdateSettlement(row.kind, row.paymentId, 'amount', e.target.value)}
                                                        className="input input-xs h-8 w-full pl-6 bg-white border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 disabled:bg-slate-100 disabled:cursor-not-allowed"
                                                    />
                                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                                                        <BangladeshiTaka size={11} />
                                                    </span>
                                                </div>

                                                <div className="sm:col-span-1 flex justify-end">
                                                    <button
                                                        type="button"
                                                        disabled={hasOutboundReturn}
                                                        onClick={() => handleDeleteSettlement(row.kind, row.paymentId)}
                                                        title="Delete installment"
                                                        className="btn btn-xs btn-ghost text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg px-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>

                {/* Submit Action Bar */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">Verification:</span> Review device valuation and payment balance before completing transaction.
                    </div>

                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
                        {/* Checkbox: Add as Pending Repair */}
                        <label className={`flex items-center gap-2 select-none px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all ${isInboundSold
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : formData.isPendingRepair
                                ? 'bg-amber-50 border-amber-300 text-amber-900 shadow-2xs cursor-pointer'
                                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 cursor-pointer'
                            }`}>
                            <input
                                type="checkbox"
                                name="isPendingRepair"
                                disabled={isInboundSold}
                                checked={formData.isPendingRepair}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setFormData((prev) => ({
                                        ...prev,
                                        isPendingRepair: checked,
                                        status: checked ? 'pending_repair' : 'active'
                                    }));
                                }}
                                className="checkbox checkbox-xs rounded border-slate-400 checked:bg-amber-600 checked:border-amber-600"
                            />
                            <div className="flex items-center gap-1.5">
                                <Wrench size={13} className={formData.isPendingRepair ? 'text-amber-700' : 'text-slate-500'} />
                                <span>Add as pending repair</span>
                            </div>
                        </label>

                        <button
                            type="button"
                            onClick={handleReset}
                            className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl px-4 cursor-pointer"
                        >
                            {isEditMode ? 'Revert Changes' : 'Reset Form'}
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="btn btn-sm bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white border-none rounded-xl shadow-sm shadow-blue-200 px-5 gap-1.5 cursor-pointer disabled:cursor-not-allowed font-semibold"
                        >
                            {isSubmitting ? (
                                <>
                                    <span className="loading loading-spinner loading-xs"></span>
                                    <span>{isEditMode ? 'Saving...' : 'Processing...'}</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={16} />
                                    <span>{isEditMode ? 'Save Full Changes' : 'Complete'}</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>

            {/* LIGHTBOX / FULLSCREEN PREVIEW MODAL */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6"
                    onClick={() => setLightboxImage(null)}
                >
                    <div
                        className="relative w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-700 flex flex-col max-h-[96vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-3.5 sm:px-5 border-b border-slate-800 bg-slate-950 text-white shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
                                    <ImageIcon size={17} />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-xs sm:text-sm font-bold text-white tracking-wide block truncate">
                                        {lightboxImage.label || 'Device Photo Inspection'}
                                    </span>
                                    <span className="text-[11px] text-slate-400 block truncate font-mono">
                                        {lightboxImage.name}
                                    </span>
                                </div>
                            </div>

                            {/* Zoom & Action Controls */}
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <div className="flex items-center bg-slate-800/90 border border-slate-700 rounded-xl p-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setZoomScale((prev) => Math.max(1, +(prev - 0.25).toFixed(2)))}
                                        disabled={zoomScale <= 1}
                                        className="btn btn-ghost btn-xs text-slate-300 hover:text-white px-2 disabled:opacity-30 disabled:hover:bg-transparent"
                                        title="Zoom Out (-)"
                                    >
                                        <ZoomOut size={13} />
                                    </button>
                                    <span className="text-[11px] font-mono font-semibold text-slate-300 px-1.5 select-none min-w-[42px] text-center">
                                        {Math.round(zoomScale * 100)}%
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setZoomScale((prev) => Math.min(3, +(prev + 0.25).toFixed(2)))}
                                        disabled={zoomScale >= 3}
                                        className="btn btn-ghost btn-xs text-slate-300 hover:text-white px-2 disabled:opacity-30 disabled:hover:bg-transparent"
                                        title="Zoom In (+)"
                                    >
                                        <ZoomIn size={13} />
                                    </button>
                                    {zoomScale !== 1 && (
                                        <button
                                            type="button"
                                            onClick={() => setZoomScale(1)}
                                            className="btn btn-ghost btn-xs text-blue-400 hover:text-blue-300 text-[10px] font-bold px-1.5"
                                            title="Reset to 100%"
                                        >
                                            Reset
                                        </button>
                                    )}
                                </div>

                                <a
                                    href={lightboxImage.preview}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-xs bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-xl gap-1 hidden sm:inline-flex"
                                    title="Open raw full-resolution photo in new browser tab"
                                >
                                    <ExternalLink size={12} />
                                    <span>Full Res</span>
                                </a>

                                <button
                                    type="button"
                                    onClick={() => setLightboxImage(null)}
                                    className="btn btn-xs btn-circle bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white border-none ml-1 transition-colors"
                                    title="Close Preview (Esc)"
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        </div>

                        {/* Image Viewer Stage (Fills Screen) */}
                        <div className="relative w-full h-[65vh] sm:h-[76vh] flex items-center justify-center p-2 sm:p-5 bg-black/80 overflow-auto">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={lightboxImage.preview}
                                alt={lightboxImage.name}
                                style={{
                                    transform: `scale(${zoomScale})`,
                                    transformOrigin: 'center center',
                                    transition: 'transform 0.15s ease-out'
                                }}
                                className="w-full h-full object-contain select-none"
                            />
                        </div>

                        {/* Footer */}
                        <div className="p-3 sm:px-5 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400 shrink-0">
                            <span className="font-mono text-[11px]">Size: {lightboxImage.size}</span>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500">
                                <span className="hidden sm:inline">Use zoom buttons to inspect cracks / scratches • Esc to close</span>
                                <button
                                    type="button"
                                    onClick={() => setLightboxImage(null)}
                                    className="text-xs text-slate-300 hover:text-white font-medium hover:underline cursor-pointer"
                                >
                                    Close Preview
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ExchangeForm;
