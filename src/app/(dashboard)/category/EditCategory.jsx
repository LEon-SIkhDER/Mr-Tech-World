"use client";
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { X, Layers } from 'lucide-react';

const EditCategory = ({ category, isOpen, onClose, refetch }) => {
    const [submitting, setSubmitting] = useState(false);
    const [name, setName] = useState(category?.name || "");
    const [description, setDescription] = useState(category?.description || "");

    useEffect(() => {
        if (category) {
            setName(category.name || "");
            setDescription(category.description || "");
        }
    }, [category]);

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

    if (!isOpen || !category) return null;

    const handleEdit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error("Category name is required");
            return;
        }

        const toastId = toast.loading("Updating category...");
        setSubmitting(true);
        try {
            const { data: result } = await axios.put(`http://localhost:5000/category/${category._id}`, {
                name: trimmedName,
                description: description.trim()
            });

            if (!result.acknowledged && !result.matchedCount) {
                throw new Error("Failed to update category");
            }

            await refetch?.();
            toast.success("Category updated successfully", { id: toastId });
            onClose();
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message || "Failed to update category", { id: toastId });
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
                        <Layers size={20} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">Edit Category</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Update category name and details</p>
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={handleEdit} className="space-y-4">
                    {/* Category Name */}
                    <div className="form-control gap-1.5">
                        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                            Category Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                            name="name"
                            type="text"
                            placeholder="e.g. Smartphones, Laptops"
                            className="input input-sm h-10 w-full bg-slate-50 border-slate-300 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>

                    {/* Description */}
                    <div className="form-control gap-1.5">
                        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                            Description
                        </label>
                        <textarea
                            name="description"
                            placeholder="Briefly describe what kind of products belong in this category..."
                            rows={3}
                            className="textarea textarea-sm w-full bg-slate-50 border-slate-300 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all resize-none"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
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

export default EditCategory;
