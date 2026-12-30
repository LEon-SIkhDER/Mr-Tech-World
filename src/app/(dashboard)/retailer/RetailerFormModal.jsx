"use client";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import axiosInstance from "@/app/lib/axiosInstance";
import toast from "react-hot-toast";
import { Store, X } from "lucide-react";

const subscribe = () => () => {};

const RetailerFormModal = ({ retailer = null, isOpen, onClose, onSaved }) => {
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);
    const isEditMode = Boolean(retailer?._id);

    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState(() => ({
        name: retailer?.name || "",
        phone: retailer?.phone || "",
        address: retailer?.address || "",
        notes: retailer?.notes || "",
    }));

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

    if (!isClient || !isOpen) return null;

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const trimmedName = formData.name.trim().replace(/\s+/g, " ");
        if (!trimmedName || trimmedName.toLowerCase() === "walk-in customer") {
            toast.error("Please enter a valid retailer name");
            return;
        }

        const payload = {
            name: trimmedName,
            phone: formData.phone.trim(),
            address: formData.address.trim(),
            notes: formData.notes.trim(),
        };

        const toastId = toast.loading(isEditMode ? "Updating retailer..." : "Adding retailer...");
        setSubmitting(true);

        try {
            if (isEditMode) {
                const { data } = await axiosInstance.put(
                    `/retailer/${encodeURIComponent(retailer._id)}`,
                    payload
                );
                if (data?.success === false) {
                    throw new Error(data?.message || "Failed to update retailer");
                }
                await onSaved?.(data);
                toast.success("Retailer updated successfully", { id: toastId });
            } else {
                const { data } = await axiosInstance.post("/retailer", payload);
                if (data?.success === false) {
                    throw new Error(data?.message || "Failed to add retailer");
                }
                await onSaved?.(data);
                toast.success("Retailer added successfully", { id: toastId });
            }
            onClose?.();
        } catch (err) {
            toast.error(
                err?.response?.data?.message ||
                    err?.message ||
                    (isEditMode ? "Failed to update retailer" : "Failed to add retailer"),
                { id: toastId }
            );
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 rounded-2xl text-left">
                <button
                    type="button"
                    onClick={() => !submitting && onClose?.()}
                    disabled={submitting}
                    className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={18} />
                </button>

                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/70 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        <Store size={20} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                            {isEditMode ? "Edit Retailer" : "Add New Retailer"}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {isEditMode
                                ? "Update retailer name or contact details (renaming syncs linked retail invoices)"
                                : "Register a wholesale retailer for quick POS suggestions and ledger tracking"}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Retailer Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                autoFocus
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. Rahim Telecom"
                                className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Phone Number
                            </label>
                            <input
                                name="phone"
                                value={formData.phone}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. 01700000000"
                                className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Shop / Address
                            </label>
                            <input
                                name="address"
                                value={formData.address}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. Bashundhara City, Level 5"
                                className="input input-sm h-9 w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Notes
                            </label>
                            <textarea
                                name="notes"
                                value={formData.notes}
                                onChange={handleChange}
                                rows={2}
                                placeholder="e.g. Credit limit or settlement terms..."
                                className="textarea textarea-sm w-full bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none resize-none"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <button
                            type="button"
                            onClick={() => onClose?.()}
                            disabled={submitting}
                            className="btn btn-sm h-9 px-4 rounded-xl text-slate-600 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border-none font-medium cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn btn-sm h-9 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl border-none shadow-sm shadow-blue-200 font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {submitting
                                ? "Saving..."
                                : isEditMode
                                  ? "Save Changes"
                                  : "Add Retailer"}
                        </button>
                    </div>
                </form>
            </div>
            <div
                className="modal-backdrop bg-slate-900/50 backdrop-blur-[2px]"
                onClick={() => !submitting && onClose?.()}
            />
        </dialog>,
        document.body
    );
};

export default RetailerFormModal;
