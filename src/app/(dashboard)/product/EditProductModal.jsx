"use client";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import toast from "react-hot-toast";
import { X, Package, SlidersHorizontal } from "lucide-react";

const STATUS_OPTIONS = [
    { value: "active", label: "Active (Visible in POS)" },
    { value: "inactive", label: "Inactive (Hidden)" }
];

const EditProductModal = ({ product, isOpen, onClose, onUpdated }) => {
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState(() => ({
        name: product?.name || "",
        category: product?.category?._id || (product?.category ? String(product.category) : ""),
        brand: product?.brand || "",
        model: product?.model || "",
        warranty: product?.warranty ?? 0,
        status: String(product?.status || "active").toLowerCase() === "inactive" ? "inactive" : "active",
        description: product?.description || "",
        notes: product?.notes || ""
    }));

    const { data: categories = [] } = useQuery({
        queryKey: ["categoriesName"],
        queryFn: async () => {
            const { data } = await axios.get("http://localhost:5000/categories/names");
            return Array.isArray(data) ? data : [];
        },
        enabled: Boolean(isOpen)
    });

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !product) return null;

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (!formData.name.trim()) {
            toast.error("Product name is required");
            return;
        }
        if (!formData.category) {
            toast.error("Please select a product category");
            return;
        }
        const parsedWarranty = formData.warranty === "" ? 0 : Number(formData.warranty);
        if (!Number.isFinite(parsedWarranty) || parsedWarranty < 0) {
            toast.error("Warranty must be 0 or greater");
            return;
        }

        const payload = {
            name: formData.name.trim(),
            category: formData.category,
            brand: formData.brand.trim(),
            model: formData.model.trim(),
            warranty: parsedWarranty,
            status: formData.status,
            description: formData.description.trim(),
            notes: formData.notes.trim()
        };

        const toastId = toast.loading("Updating product...");
        setSubmitting(true);
        try {
            const { data } = await axios.patch(`http://localhost:5000/products/${product._id}`, payload);
            if (data?.success === false) {
                throw new Error(data?.message || "Failed to update product");
            }
            toast.success("Product updated successfully", { id: toastId });
            await onUpdated?.();
            onClose?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Failed to update product", {
                id: toastId
            });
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
                        <Package size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg font-bold text-slate-900">Edit Product</h3>
                            <span className="badge badge-sm font-mono bg-indigo-50 text-indigo-700 border-indigo-200 font-bold">
                                {String(product._id).slice(-6).toUpperCase()}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                            Update general catalog details, warranty, status, or description.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Product Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                name="name"
                                required
                                value={formData.name}
                                onChange={handleChange}
                                placeholder="e.g. iPhone 15 Pro Max"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Category <span className="text-rose-500">*</span>
                            </label>
                            <select
                                name="category"
                                required
                                value={formData.category}
                                onChange={handleChange}
                                className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            >
                                <option value="">Select Category</option>
                                {formData.category &&
                                    !categories.some((c) => String(c._id) === String(formData.category)) &&
                                    product.categoryName && (
                                        <option value={formData.category}>{product.categoryName}</option>
                                    )}
                                {categories.map((cat) => (
                                    <option key={cat._id} value={cat._id}>
                                        {cat.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Status
                            </label>
                            <select
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                className="select select-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            >
                                {STATUS_OPTIONS.map((st) => (
                                    <option key={st.value} value={st.value}>
                                        {st.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Brand
                            </label>
                            <input
                                type="text"
                                name="brand"
                                value={formData.brand}
                                onChange={handleChange}
                                placeholder="e.g. Apple, Motorola"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Model
                            </label>
                            <input
                                type="text"
                                name="model"
                                value={formData.model}
                                onChange={handleChange}
                                placeholder="e.g. Edge 60 Fusion"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Warranty (Months)
                            </label>
                            <input
                                type="number"
                                min="0"
                                name="warranty"
                                value={formData.warranty}
                                onChange={handleChange}
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Internal Notes
                            </label>
                            <input
                                type="text"
                                name="notes"
                                value={formData.notes}
                                onChange={handleChange}
                                placeholder="Optional notes..."
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                                Description &amp; Specifications
                            </label>
                            <textarea
                                name="description"
                                rows={3}
                                value={formData.description}
                                onChange={handleChange}
                                placeholder="Enter specifications, key features, or box contents..."
                                className="textarea textarea-bordered w-full resize-none bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>
                    </div>

                    {/* Modal Footer */}
                    <div className="flex items-center justify-between flex-wrap gap-2.5 pt-4 border-t border-slate-100">
                        <Link
                            href={`/product/${product._id}/edit`}
                            onClick={() => onClose?.()}
                            title="Open advanced product editor (images, product type, variant attributes, prices & barcodes)"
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

export default EditProductModal;
