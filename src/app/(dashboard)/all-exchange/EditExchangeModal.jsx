"use client";
import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import { X, ArrowRightLeft, User, Smartphone, Wrench, DollarSign, SlidersHorizontal, Plus } from "lucide-react";

const DEFAULT_VARIANT_SPEC_FIELDS = [
    { id: "spec-ram", name: "RAM", placeholder: "e.g. 8GB", isDefault: true },
    { id: "spec-storage", name: "Storage", placeholder: "e.g. 256GB", isDefault: true },
    { id: "spec-color", name: "Color", placeholder: "e.g. Space Black", isDefault: true }
];

const createDefaultVariantSpecs = () =>
    DEFAULT_VARIANT_SPEC_FIELDS.map((field) => ({ ...field, value: "" }));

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
            const attrName = String(attr?.name || "").trim();
            const attrVal = String(attr?.value ?? (Array.isArray(attr?.values) ? attr.values[0] : "") ?? "").trim();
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
                    placeholder: "e.g. Value",
                    isDefault: false
                });
            }
        });
        return specs;
    }

    const legacyTitle = String(exchange?.inboundVariantTitle || "").trim();
    if (legacyTitle && legacyTitle !== "Standard") {
        return [
            ...createDefaultVariantSpecs(),
            {
                id: "spec-legacy",
                name: "Variant",
                value: legacyTitle,
                placeholder: "e.g. Value",
                isDefault: false
            }
        ];
    }

    return createDefaultVariantSpecs();
};

const GRADES = [
    { value: "good", label: "Good (8-9/10)" },
    { value: "average", label: "Average (6-7/10)" },
    { value: "damaged", label: "Damaged" },
    { value: "faulty", label: "Faulty" }
];

const DEVICE_STATUSES = [
    { value: "active", label: "Active (Ready for Sale)" },
    { value: "pending_repair", label: "Pending Repair" },
    { value: "inactive", label: "Inactive (Hidden)" }
];

const PAYMENT_METHODS = ["Cash", "bKash", "Nagad", "Card", "Bank Transfer", "Others"];

const EditExchangeModal = ({ exchange, isOpen, onClose, onUpdated }) => {
    const [submitting, setSubmitting] = useState(false);
    const [variantSpecs, setVariantSpecs] = useState(() => buildVariantSpecsFromExchange(exchange));
    const nextSpecIdRef = useRef(0);
    const [formData, setFormData] = useState(() => ({
        sellerName: exchange?.customer?.name || exchange?.customerName || "",
        sellerNumber: exchange?.customer?.phone || "",
        sellerNid: exchange?.customer?.nid || "",
        sellerAddress: exchange?.customer?.address || "",
        productName: exchange?.productName || "",
        brand: exchange?.productBrand || "",
        model: exchange?.productModel || "",
        variant: exchange?.inboundVariantTitle || "",
        physicalGrade: exchange?.physicalGrade || "good",
        batteryHealth: exchange?.batteryHealth ?? "",
        usedTime: exchange?.usedTime || "",
        hasDeviceIssues: Boolean(exchange?.hasDeviceIssues),
        deviceIssuesDetails: exchange?.deviceIssuesDetails || "",
        hasRepairHistory: Boolean(exchange?.hasRepairHistory),
        repairHistoryDetails: exchange?.repairHistoryDetails || "",
        accessories: {
            box: Boolean(exchange?.accessories?.box),
            charger: Boolean(exchange?.accessories?.charger),
            memo: Boolean(exchange?.accessories?.memo)
        },
        repairCost: exchange?.repairCost ?? 0,
        targetResalePrice: exchange?.targetResalePrice ?? 0,
        deviceStatus:
            exchange?.deviceStatus === "pending_repair"
                ? "pending_repair"
                : exchange?.deviceStatus === "inactive" || exchange?.deviceStatus === "deactive"
                    ? "inactive"
                    : "active",
        settleDueAmount: "",
        settlePaymentMethod: PAYMENT_METHODS.includes(exchange?.cashPaymentMethod)
            ? exchange.cashPaymentMethod
            : "Cash"
    }));

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !exchange) return null;

    const totalDue = Number(exchange.totalDue) || 0;
    const isSoldOrRemoved = exchange.deviceStatus === "sold" || exchange.deviceStatus === "removed";

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        if (type === "checkbox") {
            setFormData((prev) => ({
                ...prev,
                [name]: checked,
                ...(name === "hasDeviceIssues" && !checked ? { deviceIssuesDetails: "" } : {}),
                ...(name === "hasRepairHistory" && !checked ? { repairHistoryDetails: "" } : {})
            }));
            return;
        }

        if (name === "settleDueAmount") {
            if (value === "") {
                setFormData((prev) => ({ ...prev, settleDueAmount: "" }));
                return;
            }
            const num = Number(value);
            if (Number.isNaN(num)) return;
            const nextVal = num < 0 ? "0" : (num > totalDue ? String(totalDue) : value);
            setFormData((prev) => ({ ...prev, settleDueAmount: nextVal }));
            return;
        }

        setFormData((prev) => ({ ...prev, [name]: value }));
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
                name: "",
                value: "",
                placeholder: "e.g. Value",
                isDefault: false
            }
        ]);
    };

    const handleRemoveVariantSpec = (id) => {
        setVariantSpecs((prev) => prev.filter((spec) => spec.id !== id));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (!isSoldOrRemoved && !formData.productName.trim()) {
            toast.error("Customer device name is required");
            return;
        }
        if (!formData.sellerName.trim()) {
            toast.error("Customer name is required");
            return;
        }

        const seenSpecNames = new Set();
        const activeSpecs = [];
        if (!isSoldOrRemoved) {
            for (const spec of variantSpecs) {
                const specName = String(spec.name || "").trim();
                const specVal = String(spec.value || "").trim();
                if (specVal && !specName) {
                    toast.error("Please enter an attribute name for all filled variant specs");
                    return;
                }
                if (specName && specVal) {
                    const lower = specName.toLowerCase();
                    if (seenSpecNames.has(lower)) {
                        toast.error(`Duplicate variant attribute "${specName}"`);
                        return;
                    }
                    seenSpecNames.add(lower);
                    activeSpecs.push({ name: specName, value: specVal });
                }
            }
        }
        const computedVariantTitle = activeSpecs.map((s) => s.value).join(" / ");

        const settleAmt = Math.max(0, Number(formData.settleDueAmount) || 0);
        if (settleAmt > totalDue) {
            toast.error(`Settlement amount cannot exceed due balance (৳${totalDue.toLocaleString()})`);
            return;
        }

        const nextResale = Math.max(0, Number(formData.targetResalePrice) || 0);
        if (!isSoldOrRemoved && formData.deviceStatus === "active" && nextResale <= 0) {
            toast.error("Please set Target Resale Price (> ৳0) before setting device status to Active.");
            return;
        }

        const payload = {
            sellerName: formData.sellerName.trim(),
            sellerNumber: formData.sellerNumber.trim(),
            sellerNid: formData.sellerNid.trim(),
            sellerAddress: formData.sellerAddress.trim(),
            physicalGrade: formData.physicalGrade,
            batteryHealth: formData.batteryHealth === "" ? null : Number(formData.batteryHealth),
            usedTime: String(formData.usedTime || "").trim(),
            hasDeviceIssues: Boolean(formData.hasDeviceIssues),
            deviceIssuesDetails: formData.deviceIssuesDetails.trim(),
            hasRepairHistory: Boolean(formData.hasRepairHistory),
            repairHistoryDetails: formData.repairHistoryDetails.trim(),
            accessories: formData.accessories,
            repairCost: Math.max(0, Number(formData.repairCost) || 0),
            ...(isSoldOrRemoved
                ? {}
                : {
                      productName: formData.productName.trim(),
                      brand: formData.brand.trim(),
                      model: formData.model.trim(),
                      variant: computedVariantTitle,
                      variantSpecs: activeSpecs,
                      targetResalePrice: nextResale,
                      deviceStatus: formData.deviceStatus,
                      isPendingRepair: formData.deviceStatus === "pending_repair"
                  }),
            ...(settleAmt > 0
                ? {
                      settleDueAmount: settleAmt,
                      settlePaymentMethod: formData.settlePaymentMethod
                  }
                : {})
        };

        const toastId = toast.loading("Updating exchange record...");
        setSubmitting(true);
        try {
            const { data } = await axios.patch(`http://localhost:5000/exchanges/${exchange._id}`, payload);
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update exchange");
            }
            toast.success("Exchange updated successfully", { id: toastId });
            await onUpdated?.();
            onClose?.();
        } catch (error) {
            toast.error(
                error?.response?.data?.message || error.message || "Failed to update exchange record",
                { id: toastId }
            );
        } finally {
            setSubmitting(false);
        }
    };

    const modalContent = (
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-2xl bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl text-left max-h-[92vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={18} />
                </button>

                {/* Header */}
                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                        <ArrowRightLeft size={20} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-900">Edit Exchange</h3>
                            <span className="badge badge-sm font-mono bg-indigo-50 text-indigo-700 border-indigo-200 font-bold">
                                {exchange.exchangeNo || exchange.invoiceNo}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Update customer KYC, inbound device details, repair status, or settle remaining due.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Customer KYC */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <User size={14} className="text-purple-600" />
                            <span>Customer / Seller KYC</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Full Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    name="sellerName"
                                    required
                                    value={formData.sellerName}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Phone Number
                                </label>
                                <input
                                    type="text"
                                    name="sellerNumber"
                                    value={formData.sellerNumber}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    NID Number
                                </label>
                                <input
                                    type="text"
                                    name="sellerNid"
                                    value={formData.sellerNid}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Address
                                </label>
                                <input
                                    type="text"
                                    name="sellerAddress"
                                    value={formData.sellerAddress}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Inbound Device Info */}
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <Smartphone size={14} className="text-indigo-600" />
                            <span>Inbound Trade-In Device</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                    Device Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    name="productName"
                                    required={!isSoldOrRemoved}
                                    disabled={isSoldOrRemoved}
                                    value={formData.productName}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Brand</label>
                                <input
                                    type="text"
                                    name="brand"
                                    disabled={isSoldOrRemoved}
                                    value={formData.brand}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Model</label>
                                <input
                                    type="text"
                                    name="model"
                                    disabled={isSoldOrRemoved}
                                    value={formData.model}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-semibold text-slate-600">Variant Specifications</label>
                                    <button
                                        type="button"
                                        disabled={isSoldOrRemoved}
                                        onClick={handleAddVariantSpec}
                                        className="btn btn-xs h-6 min-h-6 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <Plus size={11} /> Add Spec
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    {variantSpecs.map((spec) => (
                                        <div key={spec.id} className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                                            {spec.isDefault ? (
                                                <span className="text-[10px] font-bold text-slate-500 uppercase px-1 shrink-0">
                                                    {spec.name}
                                                </span>
                                            ) : (
                                                <input
                                                    type="text"
                                                    disabled={isSoldOrRemoved}
                                                    value={spec.name}
                                                    onChange={(e) => handleVariantSpecChange(spec.id, "name", e.target.value)}
                                                    placeholder="Attr"
                                                    className="input input-xs h-7 w-16 bg-white border-slate-200 text-[11px] px-1.5 rounded disabled:bg-slate-100 disabled:cursor-not-allowed"
                                                />
                                            )}
                                            <input
                                                type="text"
                                                disabled={isSoldOrRemoved}
                                                value={spec.value}
                                                onChange={(e) => handleVariantSpecChange(spec.id, "value", e.target.value)}
                                                placeholder={spec.placeholder}
                                                className="input input-xs h-7 flex-1 min-w-0 bg-white border-slate-200 text-xs px-2 rounded disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                            />
                                            {!spec.isDefault && (
                                                <button
                                                    type="button"
                                                    disabled={isSoldOrRemoved}
                                                    onClick={() => handleRemoveVariantSpec(spec.id)}
                                                    className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                    title="Remove spec"
                                                >
                                                    <X size={12} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Physical Grade</label>
                                <select
                                    name="physicalGrade"
                                    value={formData.physicalGrade}
                                    onChange={handleChange}
                                    className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                >
                                    {GRADES.map((g) => (
                                        <option key={g.value} value={g.value}>
                                            {g.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Battery Health (%)</label>
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    name="batteryHealth"
                                    value={formData.batteryHealth}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Used Time (Months)</label>
                                <input
                                    type="text"
                                    name="usedTime"
                                    value={formData.usedTime}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        </div>

                        {/* Accessories */}
                        <div className="flex flex-wrap gap-4 pt-1">
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.box}
                                    onChange={() => handleAccessoryChange("box")}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Box</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.charger}
                                    onChange={() => handleAccessoryChange("charger")}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Charger</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={formData.accessories.memo}
                                    onChange={() => handleAccessoryChange("memo")}
                                    className="checkbox checkbox-xs checkbox-primary rounded"
                                />
                                <span>Memo</span>
                            </label>
                        </div>
                    </div>

                    {/* Technical Inspection & Pricing */}
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <Wrench size={14} className="text-amber-600" />
                            <span>Condition, Repair &amp; Resale Pricing</span>
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Repair Cost (৳)</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    name="repairCost"
                                    value={formData.repairCost}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Target Resale Price (৳)</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    name="targetResalePrice"
                                    disabled={isSoldOrRemoved}
                                    value={formData.targetResalePrice}
                                    onChange={handleChange}
                                    className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Device Status</label>
                                {isSoldOrRemoved ? (
                                    <div className="h-9 px-3 flex items-center rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 capitalize">
                                        {exchange.deviceStatus} (Locked)
                                    </div>
                                ) : (
                                    <select
                                        name="deviceStatus"
                                        value={formData.deviceStatus}
                                        onChange={handleChange}
                                        className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                                    >
                                        {DEVICE_STATUSES.map((st) => (
                                            <option key={st.value} value={st.value}>
                                                {st.label}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                            <span>
                                <span className="text-slate-500">Total Investment: </span>
                                <span className="font-mono font-bold text-slate-900">
                                    ৳{((Number(exchange.tradeInValue) || 0) + (Number(formData.repairCost) || 0)).toLocaleString()}
                                </span>
                            </span>
                            <span>
                                <span className="text-slate-500">Expected Profit: </span>
                                {Number(formData.targetResalePrice) > 0 ? (
                                    (() => {
                                        const inv = (Number(exchange.tradeInValue) || 0) + (Number(formData.repairCost) || 0);
                                        const prof = (Number(formData.targetResalePrice) || 0) - inv;
                                        return (
                                            <span className={`font-mono font-bold ${prof >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                                {prof >= 0 ? "+" : ""}৳{prof.toLocaleString()}
                                            </span>
                                        );
                                    })()
                                ) : (
                                    <span className="font-semibold text-amber-600">Resale price not set</span>
                                )}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input
                                        type="checkbox"
                                        name="hasDeviceIssues"
                                        checked={formData.hasDeviceIssues}
                                        onChange={handleChange}
                                        className="checkbox checkbox-xs checkbox-error rounded"
                                    />
                                    <span>Has Device Issues</span>
                                </label>
                                {formData.hasDeviceIssues && (
                                    <input
                                        type="text"
                                        name="deviceIssuesDetails"
                                        value={formData.deviceIssuesDetails}
                                        onChange={handleChange}
                                        placeholder="Describe device issues..."
                                        className="input input-sm h-8 w-full bg-white border-rose-200 rounded-lg text-xs"
                                    />
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input
                                        type="checkbox"
                                        name="hasRepairHistory"
                                        checked={formData.hasRepairHistory}
                                        onChange={handleChange}
                                        className="checkbox checkbox-xs checkbox-error rounded"
                                    />
                                    <span>Past Repair History</span>
                                </label>
                                {formData.hasRepairHistory && (
                                    <input
                                        type="text"
                                        name="repairHistoryDetails"
                                        value={formData.repairHistoryDetails}
                                        onChange={handleChange}
                                        placeholder="Describe repair history..."
                                        className="input input-sm h-8 w-full bg-white border-rose-200 rounded-lg text-xs"
                                    />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Due Settlement (Only when exchange has an unsettled due balance) */}
                    {totalDue > 0 && (
                        <div className="space-y-3 pt-3 border-t border-slate-100 bg-rose-50/50 p-3.5 rounded-xl border border-rose-200">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                                    <DollarSign size={14} className="text-rose-600" />
                                    <span>
                                        Settle Due Balance (
                                        {Number(exchange.customerDue) > 0 ? "Customer Owes Shop" : "Shop Owes Customer"})
                                    </span>
                                </h4>
                                <span className="text-xs font-bold font-mono text-rose-700">
                                    Due: ৳{totalDue.toLocaleString()}
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                        Payment Amount (৳)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        max={totalDue}
                                        step="any"
                                        name="settleDueAmount"
                                        value={formData.settleDueAmount}
                                        onChange={handleChange}
                                        placeholder={`Max ৳${totalDue}`}
                                        className="input input-sm h-9 w-full bg-white border-rose-300 rounded-lg text-xs font-bold text-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                                        Payment Method
                                    </label>
                                    <select
                                        name="settlePaymentMethod"
                                        value={formData.settlePaymentMethod}
                                        onChange={handleChange}
                                        className="select select-sm h-9 w-full bg-white border-rose-300 rounded-lg text-xs text-slate-900"
                                    >
                                        {PAYMENT_METHODS.map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Modal Footer */}
                    <div className="flex items-center justify-between flex-wrap gap-2.5 pt-4 border-t border-slate-100">
                        <Link
                            href={`/all-exchange/${exchange._id}/edit`}
                            onClick={() => onClose?.()}
                            title="Open advanced exchange editor (photos, IMEI, store device, valuation)"
                            className="btn btn-sm bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-indigo-200 hover:border-indigo-300 rounded-xl px-3.5 gap-1.5 cursor-pointer"
                        >
                            <SlidersHorizontal size={14} />
                            <span>Advanced Edit</span>
                        </Link>

                        <div className="flex items-center gap-2.5">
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
                                className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white border-none rounded-xl px-5 cursor-pointer"
                            >
                                {submitting ? (
                                    <>
                                        <span className="loading loading-spinner loading-xs" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <span>Save Changes</span>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
            <div className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
        </dialog>
    );

    return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
};

export default EditExchangeModal;
