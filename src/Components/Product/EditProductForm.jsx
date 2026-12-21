"use client";
import React, { useState, useRef, useEffect, useContext } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import imageCompression from "browser-image-compression";
import { ArrowLeft, Layers, Package, Plus, RefreshCw, RotateCcw, Save, ShieldAlert, Star, UploadCloud, X } from "lucide-react";
import DataContext from "@/Context/DataContext";
import AddCategory from "@/app/(dashboard)/category/AddCategory";
import upLoadImagesToCloudinary from "@/app/lib/upLoadImagesToCloudinary";

const getAttrValues = (attr) => {
    if (Array.isArray(attr?.values)) return attr.values.filter(Boolean);
    if (Array.isArray(attr?.value)) return attr.value.filter(Boolean);
    return [];
};

const buildCartesianCombos = (attrs) => {
    const valid = (attrs || []).filter((a) => getAttrValues(a).length > 0);
    if (valid.length === 0) return [];
    const arrays = valid.map((a) => getAttrValues(a));
    let combos = [[]];
    for (const arr of arrays) {
        combos = combos.flatMap((prev) => arr.map((v) => [...prev, v]));
    }
    return combos;
};

const buildEditDefaults = (product) => {
    const rawImages = Array.isArray(product?.images) && product.images.length > 0
        ? product.images
        : product?.image
            ? [product.image]
            : [];
    const images = rawImages
        .map((img, idx) => {
            if (typeof img === "string") {
                const url = img.trim();
                return url ? { url, publicId: "", preview: url, isExisting: true, key: `existing-${idx}-${url}` } : null;
            }
            if (img && typeof img === "object" && img.url) {
                return {
                    url: String(img.url).trim(),
                    publicId: img.publicId || "",
                    preview: String(img.url).trim(),
                    isExisting: true,
                    key: `existing-${idx}-${img.url}`
                };
            }
            return null;
        })
        .filter(Boolean);

    const pType = product?.productType === "variable" ? "variable" : "simple";

    const rawAttrs = Array.isArray(product?.variantAttributes) ? product.variantAttributes : [];
    const attributeRows = rawAttrs.length > 0
        ? rawAttrs.map((a, idx) => ({
            id: `attr-init-${idx}`,
            name: String(a?.name || "").trim(),
            values: getAttrValues(a)
        }))
        : [{ id: "attr-init-0", name: "", values: [] }];

    const rawVariants = Array.isArray(product?.variants) ? product.variants : [];
    const variantRows = rawVariants.map((v, idx) => {
        const qty = Number(v?.quantity) || 0;
        const batchesCount = Array.isArray(v?.batches) ? v.batches.length : 0;
        const imeisCount = Array.isArray(v?.imeis) ? v.imeis.length : 0;
        const hasInventory = qty > 0 || batchesCount > 0 || imeisCount > 0;
        return {
            rowKey: v?.variantId || `var-${idx}-${v?.title || "std"}`,
            variantId: v?.variantId || "",
            title: String(v?.title || (pType === "simple" ? "Standard" : "")),
            combination: Array.isArray(v?.combination) ? v.combination : [],
            attributes: Array.isArray(v?.attributes) ? v.attributes : [],
            barcode: String(v?.barcode || ""),
            retailPrice: v?.retailPrice !== undefined && v?.retailPrice !== null ? String(v.retailPrice) : "0",
            mrp: v?.mrp !== undefined && v?.mrp !== null ? String(v.mrp) : "0",
            quantity: qty,
            batchesCount,
            imeisCount,
            hasInventory
        };
    });

    const hasInventoryHistory = variantRows.some((v) => v.hasInventory);
    const hasActiveImeis = (Number(product?.activeImeisCount) || 0) > 0 || variantRows.some((v) => v.imeisCount > 0);

    return {
        name: product?.name || "",
        category: product?.category?._id || (product?.category ? String(product.category) : ""),
        brand: product?.brand || "",
        model: product?.model || "",
        warranty: product?.warranty !== undefined && product?.warranty !== null ? String(product.warranty) : "0",
        status: String(product?.status || "active").toLowerCase() === "inactive" ? "inactive" : "active",
        hasImei: Boolean(product?.hasImei),
        description: product?.description || "",
        notes: product?.notes || "",
        images,
        productType: pType,
        attributeRows,
        variantRows,
        hasInventoryHistory,
        hasActiveImeis
    };
};

const EditProductForm = ({ initialProduct }) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const { selectRef } = useContext(DataContext);
    const defaults = buildEditDefaults(initialProduct);

    const [submitting, setSubmitting] = useState(false);

    // Section 1: General Info
    const [name, setName] = useState(() => defaults.name);
    const [category, setCategory] = useState(() => defaults.category);
    const [brand, setBrand] = useState(() => defaults.brand);
    const [model, setModel] = useState(() => defaults.model);
    const [warranty, setWarranty] = useState(() => defaults.warranty);
    const [status, setStatus] = useState(() => defaults.status);
    const [hasImei, setHasImei] = useState(() => defaults.hasImei);
    const [description, setDescription] = useState(() => defaults.description);
    const [notes, setNotes] = useState(() => defaults.notes);

    // Images
    const [images, setImages] = useState(() => defaults.images);
    const compressedCache = useRef(new Map());
    const fileInputRef = useRef(null);
    const imagesRef = useRef(images);

    // Section 2 & 3: Product Type, Variant Attributes & Variant Rows
    const [productType, setProductType] = useState(() => defaults.productType);
    const [attributeRows, setAttributeRows] = useState(() => defaults.attributeRows);
    const [variantRows, setVariantRows] = useState(() => defaults.variantRows);
    const nextAttrIdRef = useRef(0);
    const nextVarKeyRef = useRef(0);

    const { data: categoriesName = [], refetch: refetchCategories } = useQuery({
        queryKey: ["categoriesName"],
        queryFn: async () => {
            const { data } = await axios.get("http://localhost:5000/categories/names");
            return Array.isArray(data) ? data : [];
        }
    });

    useEffect(() => {
        imagesRef.current = images;
    }, [images]);

    useEffect(() => {
        return () => {
            imagesRef.current.forEach((img) => {
                if (img.preview?.startsWith("blob:")) URL.revokeObjectURL(img.preview);
            });
        };
    }, []);

    // Quietly pre-compress newly selected image files
    const handleImageUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        const validFiles = files.filter((file) => {
            if (!file.type.startsWith("image/")) {
                toast.error(`${file.name} is not an image file`);
                return false;
            }
            if (file.size > 10 * 1024 * 1024) {
                toast.error(`${file.name} exceeds 10MB size limit`);
                return false;
            }
            return true;
        });

        if (validFiles.length === 0) return;

        const newItems = validFiles.map((file, idx) => ({
            file,
            preview: URL.createObjectURL(file),
            isExisting: false,
            key: `new-${Date.now()}-${idx}-${file.name}`
        }));

        setImages((prev) => [...prev, ...newItems]);
        if (fileInputRef.current) fileInputRef.current.value = "";

        // Background compress
        await Promise.all(
            validFiles.map(async (file) => {
                if (compressedCache.current.has(file)) return;
                try {
                    const compressed = await imageCompression(file, {
                        maxSizeMB: 0.3,
                        maxWidthOrHeight: 1200,
                        useWebWorker: true,
                        fileType: "image/webp",
                        initialQuality: 0.8
                    });
                    compressedCache.current.set(file, compressed);
                } catch {
                    compressedCache.current.set(file, file);
                }
            })
        );
    };

    const handleRemoveImage = (indexToRemove) => {
        setImages((prev) => {
            const target = prev[indexToRemove];
            if (target?.preview?.startsWith("blob:")) URL.revokeObjectURL(target.preview);
            return prev.filter((_, i) => i !== indexToRemove);
        });
    };

    const handleMakePrimaryImage = (index) => {
        if (index === 0) return;
        setImages((prev) => {
            const copy = [...prev];
            const [picked] = copy.splice(index, 1);
            copy.unshift(picked);
            return copy;
        });
    };

    const handleClearAllImages = () => {
        images.forEach((img) => {
            if (img.preview?.startsWith("blob:")) URL.revokeObjectURL(img.preview);
        });
        setImages([]);
        compressedCache.current.clear();
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // Variant Attribute handlers
    const handleAddAttributeRow = () => {
        nextAttrIdRef.current += 1;
        setAttributeRows((prev) => [
            ...prev,
            { id: `attr-new-${nextAttrIdRef.current}`, name: "", values: [] }
        ]);
    };

    const handleAttributeNameChange = (id, newName) => {
        setAttributeRows((prev) => prev.map((a) => (a.id === id ? { ...a, name: newName } : a)));
    };

    const handleRemoveAttributeRow = (id) => {
        setAttributeRows((prev) => prev.filter((a) => a.id !== id));
    };

    const handleAddAttributeValue = (id, rawVal) => {
        const trimmed = String(rawVal || "").trim();
        if (!trimmed) return false;
        const target = attributeRows.find((a) => a.id === id);
        if (target?.values?.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
            toast.error(`"${trimmed}" has already been added to this attribute!`);
            return false;
        }
        setAttributeRows((prev) =>
            prev.map((a) => (a.id === id ? { ...a, values: [...(a.values || []), trimmed] } : a))
        );
        return true;
    };

    const handleRemoveAttributeValue = (id, valToRemove) => {
        setAttributeRows((prev) =>
            prev.map((a) =>
                a.id === id
                    ? { ...a, values: a.values.filter((v) => v !== valToRemove) }
                    : a
            )
        );
    };

    // Variant Rows handlers
    const handleProductTypeSwitch = (nextType) => {
        if (defaults.hasInventoryHistory || nextType === productType) return;
        setProductType(nextType);
        if (nextType === "simple") {
            const firstExisting = variantRows[0];
            setVariantRows([
                {
                    rowKey: firstExisting?.rowKey || "std-0",
                    variantId: firstExisting?.variantId || "",
                    title: "Standard",
                    combination: [],
                    attributes: [],
                    barcode: firstExisting?.barcode || "",
                    retailPrice: firstExisting?.retailPrice || "0",
                    mrp: firstExisting?.mrp || "0",
                    quantity: 0,
                    batchesCount: 0,
                    imeisCount: 0,
                    hasInventory: false
                }
            ]);
        }
    };

    const handleVariantRowChange = (rowKey, field, val) => {
        setVariantRows((prev) =>
            prev.map((r) => (r.rowKey === rowKey ? { ...r, [field]: val } : r))
        );
    };

    const handleRemoveVariantRow = (row) => {
        if (row.hasInventory || productType === "simple") return;
        setVariantRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey));
    };

    const handleSyncCombinationsFromAttributes = () => {
        if (productType !== "variable") return;
        const cleanAttrs = attributeRows
            .map((a) => ({ name: a.name.trim(), values: a.values.filter(Boolean) }))
            .filter((a) => a.name && a.values.length > 0);
        if (cleanAttrs.length === 0) {
            toast.error("Please add at least one attribute name and value first.");
            return;
        }
        const combos = buildCartesianCombos(cleanAttrs);
        const existingTitles = new Set(variantRows.map((r) => r.title.trim().toLowerCase()));
        const additions = [];
        combos.forEach((combo) => {
            const title = combo.join(" / ");
            if (!existingTitles.has(title.toLowerCase())) {
                nextVarKeyRef.current += 1;
                additions.push({
                    rowKey: `sync-var-${nextVarKeyRef.current}`,
                    variantId: "",
                    title,
                    combination: combo,
                    attributes: combo.map((val, idx) => ({ name: cleanAttrs[idx].name, value: val })),
                    barcode: "",
                    retailPrice: "0",
                    mrp: "0",
                    quantity: 0,
                    batchesCount: 0,
                    imeisCount: 0,
                    hasInventory: false
                });
            }
        });
        if (additions.length === 0) {
            toast("All attribute combinations are already listed.");
        } else {
            setVariantRows((prev) => [...prev, ...additions]);
            toast.success(`Added ${additions.length} new variant combination(s)`);
        }
    };

    const handleRevertAll = () => {
        images.forEach((img) => {
            if (img.preview?.startsWith("blob:")) URL.revokeObjectURL(img.preview);
        });
        compressedCache.current.clear();
        const fresh = buildEditDefaults(initialProduct);
        setName(fresh.name);
        setCategory(fresh.category);
        setBrand(fresh.brand);
        setModel(fresh.model);
        setWarranty(fresh.warranty);
        setStatus(fresh.status);
        setHasImei(fresh.hasImei);
        setDescription(fresh.description);
        setNotes(fresh.notes);
        setImages(fresh.images);
        setProductType(fresh.productType);
        setAttributeRows(fresh.attributeRows);
        setVariantRows(fresh.variantRows);
        toast.success("Reverted changes to saved product values");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!name.trim()) {
            toast.error("Product name is required");
            return;
        }
        if (!category) {
            toast.error("Please select a product category");
            return;
        }
        const parsedWarranty = warranty === "" ? 0 : Number(warranty);
        if (!Number.isFinite(parsedWarranty) || parsedWarranty < 0) {
            toast.error("Warranty must be 0 or greater");
            return;
        }

        let cleanAttributesPayload = [];
        let cleanTypesPayload = [];
        if (productType === "variable") {
            if (attributeRows.length === 0) {
                toast.error("Variable product requires at least one variant attribute.");
                return;
            }
            const seenAttrNames = new Set();
            for (let i = 0; i < attributeRows.length; i++) {
                const attrName = String(attributeRows[i].name || "").trim();
                const vals = (attributeRows[i].values || []).map((v) => String(v).trim()).filter(Boolean);
                if (!attrName) {
                    toast.error(`Variant attribute name cannot be empty (Row #${i + 1}).`);
                    return;
                }
                if (vals.length === 0) {
                    toast.error(`Please add at least one value for "${attrName}".`);
                    return;
                }
                const lower = attrName.toLowerCase();
                if (seenAttrNames.has(lower)) {
                    toast.error(`Duplicate variant attribute "${attrName}".`);
                    return;
                }
                seenAttrNames.add(lower);
                cleanAttributesPayload.push({ name: attrName, values: vals });
                cleanTypesPayload.push(attrName);
            }
        }

        const variantsPayload = [];
        for (let i = 0; i < variantRows.length; i++) {
            const row = variantRows[i];
            const rPrice = row.retailPrice === "" ? 0 : Number(row.retailPrice);
            const mrpVal = row.mrp === "" ? 0 : Number(row.mrp);
            if (!Number.isFinite(rPrice) || rPrice < 0) {
                toast.error(`Invalid Retail Price for "${row.title || `Variant #${i + 1}`}"`);
                return;
            }
            if (!Number.isFinite(mrpVal) || mrpVal < 0) {
                toast.error(`Invalid MRP for "${row.title || `Variant #${i + 1}`}"`);
                return;
            }
            if (productType === "variable" && !String(row.title || "").trim()) {
                toast.error(`Variant title cannot be empty (Row #${i + 1})`);
                return;
            }
            variantsPayload.push({
                ...(row.variantId ? { variantId: row.variantId } : {}),
                title: productType === "simple" ? "Standard" : row.title.trim(),
                combination: productType === "simple" ? [] : row.combination,
                attributes: productType === "simple" ? [] : row.attributes,
                barcode: String(row.barcode || "").trim(),
                retailPrice: rPrice,
                mrp: mrpVal
            });
        }

        setSubmitting(true);
        const toastId = toast.loading("Saving product changes...");
        try {
            // Upload any newly added image files
            const newImageItems = images.filter((img) => !img.isExisting && img.file);
            let uploadedNewUrls = [];
            if (newImageItems.length > 0) {
                toast.loading("Uploading new images...", { id: toastId });
                const filesToUpload = newImageItems.map((img) => compressedCache.current.get(img.file) || img.file);
                uploadedNewUrls = await upLoadImagesToCloudinary(filesToUpload);
            }

            let uploadCursor = 0;
            const mergedImages = images
                .map((img) => {
                    if (img.isExisting) {
                        return { url: img.url, ...(img.publicId ? { publicId: img.publicId } : {}) };
                    }
                    const uploaded = uploadedNewUrls[uploadCursor++] || {};
                    return uploaded.url ? { url: uploaded.url, publicId: uploaded.publicId || "" } : null;
                })
                .filter(Boolean);

            toast.loading("Updating product...", { id: toastId });
            const payload = {
                name: name.trim(),
                category,
                brand: brand.trim(),
                model: model.trim(),
                warranty: parsedWarranty,
                status,
                hasImei,
                description: description.trim(),
                notes: notes.trim(),
                images: mergedImages,
                productType,
                variantTypes: cleanTypesPayload,
                variantAttributes: cleanAttributesPayload,
                variants: variantsPayload
            };

            const { data } = await axios.patch(`http://localhost:5000/products/${initialProduct._id}`, payload);
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update product");
            }

            toast.success("Product updated successfully!", { id: toastId });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["product-details"] });
            queryClient.invalidateQueries({ queryKey: ["productsName"] });
            queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
            queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] });
            router.push(`/product/${initialProduct._id}`);
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to update product", {
                id: toastId
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <form onSubmit={handleSubmit} className="max-w-5xl mx-auto py-8 px-4 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <Link
                            href={`/product/${initialProduct._id}`}
                            className="btn btn-sm btn-ghost p-1.5 hover:bg-slate-100 text-slate-700 rounded-xl"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold text-slate-900">Advanced Edit Product</h1>
                                <span className="badge badge-sm font-mono bg-indigo-50 text-indigo-700 border-indigo-200 font-bold">
                                    {String(initialProduct._id).slice(-6).toUpperCase()}
                                </span>
                                <span className="badge badge-sm bg-slate-900 text-white font-semibold">
                                    Advanced Edit
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                Modify full catalog details, images, variant attributes, barcodes, and pricing.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleRevertAll}
                        className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl gap-1.5 cursor-pointer self-start sm:self-auto"
                    >
                        <RotateCcw size={14} />
                        <span>Revert Changes</span>
                    </button>
                </div>

                {/* Guardrail Banner */}
                {(defaults.hasInventoryHistory || defaults.hasActiveImeis) && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-900">
                        <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                            <p className="font-bold">Protected Inventory &amp; Batch History</p>
                            <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                                {defaults.hasInventoryHistory && (
                                    <li>Product Type and deleting variants with stock/batch history are locked. Stock quantities, batches, and IMEIs are preserved safely.</li>
                                )}
                                {defaults.hasActiveImeis && (
                                    <li>IMEI tracking cannot be disabled while active IMEIs are in stock.</li>
                                )}
                            </ul>
                        </div>
                    </div>
                )}

                {/* Section 1: General Info & Images */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex items-center gap-2.5">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold shrink-0">1</span>
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">General Information</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Update catalog title, category, warranty, images, and specifications.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Product Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. iPhone 15 Pro Max..."
                                className="input w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Product Category <span className="text-rose-500">*</span>
                            </label>
                            <div className="flex gap-2 items-center">
                                <select
                                    required
                                    ref={selectRef}
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="select w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 text-sm"
                                >
                                    <option value="">Select Category</option>
                                    {category &&
                                        !categoriesName.some((c) => String(c._id) === String(category)) &&
                                        initialProduct?.categoryName && (
                                            <option value={category}>{initialProduct.categoryName}</option>
                                        )}
                                    {categoriesName.map((cat) => (
                                        <option key={cat._id} value={cat._id}>
                                            {cat.name}
                                        </option>
                                    ))}
                                </select>
                                <AddCategory
                                    className="btn btn-square shrink-0 border-slate-300 hover:bg-slate-100"
                                    refetch={refetchCategories}
                                >
                                    <Plus size={18} />
                                </AddCategory>
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Brand</label>
                            <input
                                type="text"
                                value={brand}
                                onChange={(e) => setBrand(e.target.value)}
                                placeholder="e.g. Apple, Samsung..."
                                className="input w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Model / Model Number</label>
                            <input
                                type="text"
                                value={model}
                                onChange={(e) => setModel(e.target.value)}
                                placeholder="e.g. A3106..."
                                className="input w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Warranty (Months)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={warranty}
                                    onChange={(e) => setWarranty(e.target.value)}
                                    className="input w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 text-sm"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Status</label>
                                <select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    className="select w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 text-sm"
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col justify-end gap-1.5">
                            <label className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold select-none ${defaults.hasActiveImeis && hasImei
                                ? "bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed"
                                : "bg-slate-50 border-slate-200 text-slate-700 cursor-pointer hover:bg-slate-100"
                                }`}>
                                <input
                                    type="checkbox"
                                    disabled={defaults.hasActiveImeis && hasImei}
                                    checked={hasImei}
                                    onChange={(e) => setHasImei(e.target.checked)}
                                    className="checkbox checkbox-sm checkbox-primary rounded"
                                />
                                <span>Track IMEI / Hardware Serials</span>
                            </label>
                        </div>

                        {/* Product Images */}
                        <div className="md:col-span-2 flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                    Product Images {images.length > 0 && <span className="text-slate-400 font-normal">({images.length} selected)</span>}
                                </label>
                                {images.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleClearAllImages}
                                        className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                    >
                                        Clear All
                                    </button>
                                )}
                            </div>

                            {images.length > 0 ? (
                                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                                    <div className="flex flex-wrap gap-3 items-center">
                                        {images.map((imgItem, index) => (
                                            <div key={imgItem.key || index} className="relative w-24 h-24 rounded-xl border border-slate-200 bg-white p-1 overflow-hidden group shadow-2xs">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={imgItem.preview} alt={`Product ${index + 1}`} className="w-full h-full object-contain rounded-lg" />
                                                {index === 0 ? (
                                                    <span className="absolute bottom-1 left-1 bg-indigo-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs pointer-events-none">
                                                        Thumbnail
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleMakePrimaryImage(index)}
                                                        title="Set as primary thumbnail"
                                                        className="absolute bottom-1 left-1 bg-white/90 hover:bg-indigo-600 text-slate-600 hover:text-white rounded-full p-1 border border-slate-200 shadow-xs transition-colors cursor-pointer"
                                                    >
                                                        <Star size={11} />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveImage(index)}
                                                    title="Remove this image"
                                                    className="absolute top-1 right-1 bg-rose-100 hover:bg-rose-600 hover:text-white text-rose-500 rounded-full p-1 border border-rose-200 shadow-xs transition-colors cursor-pointer"
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>
                                        ))}

                                        <div
                                            onClick={() => fileInputRef.current?.click()}
                                            className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-white hover:bg-indigo-50/40 flex flex-col items-center justify-center cursor-pointer transition-colors text-slate-500 hover:text-indigo-600 gap-1 shrink-0"
                                        >
                                            <Plus size={20} />
                                            <span className="text-[11px] font-medium">Add More</span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-400">First image is used as the primary thumbnail across POS and product tables.</p>
                                </div>
                            ) : (
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl p-6 text-center cursor-pointer transition-colors duration-150 flex flex-col items-center justify-center gap-1.5 bg-slate-50/60"
                                >
                                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-1">
                                        <UploadCloud size={20} />
                                    </div>
                                    <p className="text-sm font-medium text-slate-700">Click to upload product images</p>
                                    <p className="text-xs text-slate-400">Select one or multiple images</p>
                                </div>
                            )}
                            <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </div>

                        <div className="md:col-span-2 flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Product Description &amp; Specifications
                            </label>
                            <textarea
                                rows={4}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Enter specifications, key features, or box contents..."
                                className="textarea textarea-bordered w-full resize-none border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>

                        <div className="md:col-span-2 flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                Internal Notes <span className="text-[10px] text-slate-400 font-normal lowercase">(optional)</span>
                            </label>
                            <input
                                type="text"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Optional internal remarks..."
                                className="input w-full border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Section 2: Product Type & Variant Attributes */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold shrink-0">2</span>
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Product Type &amp; Variant Attributes</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Configure catalog attribute options for this product.</p>
                            </div>
                        </div>

                        <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 shrink-0 self-start sm:self-auto">
                            <button
                                type="button"
                                disabled={defaults.hasInventoryHistory}
                                onClick={() => handleProductTypeSwitch("simple")}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${productType === "simple" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900 cursor-pointer"}`}
                            >
                                <Package size={14} />
                                <span>Simple Product</span>
                            </button>
                            <button
                                type="button"
                                disabled={defaults.hasInventoryHistory}
                                onClick={() => handleProductTypeSwitch("variable")}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${productType === "variable" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900 cursor-pointer"}`}
                            >
                                <Layers size={14} />
                                <span>Variable Product</span>
                            </button>
                        </div>
                    </div>

                    {productType === "simple" ? (
                        <div className="p-4 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 text-xs text-slate-600">
                            <strong className="text-indigo-950 block mb-0.5">Simple Product (Single Standard Variant)</strong>
                            Edit the standard barcode, retail price, and MRP in Section 3 below.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {attributeRows.map((attr) => (
                                <div key={attr.id} className="rounded-xl flex flex-col sm:flex-row sm:items-end gap-3 p-4 border border-slate-200 bg-slate-50">
                                    <div className="shrink-0 flex flex-col gap-1">
                                        <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Variant Name</label>
                                        <input
                                            value={attr.name}
                                            onChange={(e) => handleAttributeNameChange(attr.id, e.target.value)}
                                            type="text"
                                            placeholder="e.g. Color"
                                            className="input border-slate-300 focus:border-indigo-400 focus:outline-none text-slate-900 placeholder:text-slate-400 text-sm"
                                        />
                                    </div>
                                    <div className="w-full flex flex-col gap-1">
                                        <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Variant Values</label>
                                        <div className="input gap-1 flex-wrap w-full border-slate-300 bg-white flex items-center min-h-10 py-1">
                                            {attr.values.map((val) => (
                                                <div key={val} className="flex items-center bg-indigo-100 text-indigo-700 rounded px-1.5 py-0.5 text-xs font-medium gap-1">
                                                    <span>{val}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveAttributeValue(attr.id, val)}
                                                        className="cursor-pointer hover:scale-110 text-indigo-500 hover:text-indigo-700"
                                                    >
                                                        <X size={11} />
                                                    </button>
                                                </div>
                                            ))}
                                            <input
                                                type="text"
                                                placeholder="Type value & press Enter"
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter" || e.key === ",") {
                                                        e.preventDefault();
                                                        if (handleAddAttributeValue(attr.id, e.target.value)) {
                                                            e.target.value = "";
                                                        }
                                                    }
                                                }}
                                                onBlur={(e) => {
                                                    if (e.target.value.trim()) {
                                                        handleAddAttributeValue(attr.id, e.target.value);
                                                        e.target.value = "";
                                                    }
                                                }}
                                                className="flex-1 min-w-32 text-sm text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
                                            />
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveAttributeRow(attr.id)}
                                        className="cursor-pointer hover:bg-rose-100 hover:text-rose-600 text-slate-400 p-2 rounded-lg duration-200 mb-0.5 self-end"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            ))}

                            <button
                                type="button"
                                onClick={handleAddAttributeRow}
                                className="btn btn-sm border-slate-300 text-slate-600 hover:bg-slate-100 bg-white gap-1.5 cursor-pointer"
                            >
                                <Plus size={16} /> Add New Attribute
                            </button>
                        </div>
                    )}
                </div>

                {/* Section 3: Catalog Variants (Pricing & Barcodes) */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                    <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold shrink-0">3</span>
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">Catalog Variants (Pricing &amp; Barcodes)</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Update variant labels, barcodes, retail price, and MRP. Existing stock and batches remain intact.</p>
                            </div>
                        </div>

                        {productType === "variable" && (
                            <button
                                type="button"
                                onClick={handleSyncCombinationsFromAttributes}
                                className="btn btn-sm bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 gap-1.5 cursor-pointer self-start sm:self-auto"
                            >
                                <RefreshCw size={14} /> Sync Combinations from Attributes
                            </button>
                        )}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr className="text-xs text-slate-600 uppercase tracking-wide border-b border-slate-200 *:px-3">
                                    <th>S/N</th>
                                    <th>Variant</th>
                                    <th>Barcode</th>
                                    <th>Retail Price (৳)</th>
                                    <th>MRP (৳)</th>
                                    <th className="text-center">Stock / Batches</th>
                                    <th className="text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {variantRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="text-center py-6 text-xs text-slate-400">
                                            No catalog variants yet. Click &quot;Sync Combinations from Attributes&quot; to generate rows.
                                        </td>
                                    </tr>
                                ) : (
                                    variantRows.map((row, idx) => (
                                        <tr key={row.rowKey} className="hover:bg-slate-50 *:px-3 border-b border-slate-100">
                                            <th className="text-slate-500 font-normal">{idx + 1}</th>
                                            <td className="min-w-44">
                                                {productType === "simple" ? (
                                                    <span className="badge badge-sm bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold">
                                                        Standard
                                                    </span>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        value={row.title}
                                                        onChange={(e) => handleVariantRowChange(row.rowKey, "title", e.target.value)}
                                                        className="input input-sm input-bordered border-slate-300 w-full text-xs font-semibold text-slate-800 focus:border-indigo-400 focus:outline-none"
                                                    />
                                                )}
                                            </td>
                                            <td>
                                                <input
                                                    type="text"
                                                    value={row.barcode}
                                                    onChange={(e) => handleVariantRowChange(row.rowKey, "barcode", e.target.value)}
                                                    placeholder="Barcode..."
                                                    className="input input-sm input-bordered border-slate-300 w-40 font-mono text-xs text-slate-800 focus:border-indigo-400 focus:outline-none"
                                                />
                                            </td>
                                            <td>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={row.retailPrice}
                                                    onChange={(e) => handleVariantRowChange(row.rowKey, "retailPrice", e.target.value)}
                                                    className="input input-sm input-bordered border-slate-300 w-32 text-xs font-semibold text-slate-800 focus:border-indigo-400 focus:outline-none"
                                                />
                                            </td>
                                            <td>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={row.mrp}
                                                    onChange={(e) => handleVariantRowChange(row.rowKey, "mrp", e.target.value)}
                                                    className="input input-sm input-bordered border-slate-300 w-32 text-xs font-semibold text-slate-800 focus:border-indigo-400 focus:outline-none"
                                                />
                                            </td>
                                            <td className="text-center whitespace-nowrap">
                                                <span className="badge badge-sm bg-slate-100 text-slate-700 border-slate-200 font-mono text-[11px]">
                                                    {row.quantity} qty • {row.batchesCount} batch
                                                </span>
                                            </td>
                                            <td className="text-center">
                                                {row.hasInventory || productType === "simple" ? (
                                                    <span
                                                        className="text-xs text-slate-400"
                                                        title={row.hasInventory ? "Cannot remove variant with stock or batch history" : ""}
                                                    >
                                                        —
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveVariantRow(row)}
                                                        className="btn btn-ghost btn-xs btn-square text-rose-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                    <Link href={`/product/${initialProduct._id}`} className="btn btn-sm border-slate-300 text-slate-600 bg-white hover:bg-slate-100">
                        Cancel
                    </Link>
                    <button
                        disabled={submitting}
                        type="submit"
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-sm gap-2 px-6 cursor-pointer"
                    >
                        <Save size={16} /> {submitting ? "Saving..." : "Save Full Changes"}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default EditProductForm;
