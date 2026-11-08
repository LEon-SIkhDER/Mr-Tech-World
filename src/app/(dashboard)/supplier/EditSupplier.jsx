"use client";
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { X, Building2 } from 'lucide-react';

const EditSupplier = ({ supplier, isOpen, onClose, refetch }) => {
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        phone: "",
        contactPerson: "",
        email: "",
        address: "",
        notes: ""
    });

    useEffect(() => {
        if (supplier) {
            setFormData({
                name: supplier.name || "",
                phone: supplier.phone || "",
                contactPerson: supplier.contactPerson || "",
                email: supplier.email || "",
                address: supplier.address || "",
                notes: supplier.notes || ""
            });
        }
    }, [supplier]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose?.();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || !supplier) return null;

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleEdit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const trimmedName = formData.name?.trim();
        const trimmedPhone = formData.phone?.trim();

        if (!trimmedName) {
            toast.error("Supplier name is required");
            return;
        }
        if (!trimmedPhone) {
            toast.error("Phone number is required");
            return;
        }

        const toastId = toast.loading("Updating supplier...");
        setSubmitting(true);
        try {
            const { data: result } = await axios.put(`http://localhost:5000/supplier/${supplier._id}`, {
                name: trimmedName,
                phone: trimmedPhone,
                contactPerson: (formData.contactPerson || "").trim(),
                email: (formData.email || "").trim(),
                address: (formData.address || "").trim(),
                notes: (formData.notes || "").trim()
            });

            if (!result.acknowledged && !result.matchedCount) {
                throw new Error("Failed to update supplier");
            }

            await refetch?.();
            toast.success("Supplier updated successfully", { id: toastId });
            onClose();
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || "Failed to update supplier", { id: toastId });
        } finally {
            setSubmitting(false);
        }
    };

    const modalContent = (
        <dialog className="modal modal-open z-50">
            <div className="modal-box max-w-lg bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl text-left">
                {/* Close button */}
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
                        <Building2 size={20} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">Edit Supplier</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Update vendor contact details, terms, or address</p>
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={handleEdit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Supplier Name */}
                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Supplier Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. Star Tech Ltd"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {/* Phone */}
                        <div className="form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Phone Number <span className="text-rose-500">*</span>
                            </label>
                            <input
                                required
                                name="phone"
                                value={formData.phone}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. 01700000000"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {/* Contact Person */}
                        <div className="form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Contact Person
                            </label>
                            <input
                                name="contactPerson"
                                value={formData.contactPerson}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. Kamal Hossain"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {/* Email */}
                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Email Address
                            </label>
                            <input
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                type="email"
                                placeholder="e.g. sales@vendor.com"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {/* Address */}
                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Address / Shop Location
                            </label>
                            <input
                                name="address"
                                value={formData.address}
                                onChange={handleChange}
                                type="text"
                                placeholder="e.g. Multiplan Center, Dhaka"
                                className="input input-sm h-9 w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        {/* Notes */}
                        <div className="sm:col-span-2 form-control gap-1">
                            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                                Notes &amp; Terms
                            </label>
                            <textarea
                                name="notes"
                                value={formData.notes}
                                onChange={handleChange}
                                rows={2}
                                placeholder="e.g. 7 days replacement terms..."
                                className="textarea textarea-sm w-full bg-slate-50 border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none resize-none"
                            />
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn btn-sm h-9 px-4 rounded-xl text-slate-600 bg-slate-100 hover:bg-slate-200 border-none font-medium cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn btn-sm h-9 px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl border-none shadow-sm shadow-indigo-200 font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {submitting ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="button" onClick={onClose}>close</button>
            </form>
        </dialog>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};

export default EditSupplier;
