"use client";
import React, { useState, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { format } from 'date-fns';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, FolderTree, Search, Boxes, Layers, X, ShieldAlert } from 'lucide-react';
import AddCategory from './AddCategory';
import EditCategory from './EditCategory';
import ActionDropdown from '@/Components/ActionDropdown';

const Category = () => {
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [editingCategory, setEditingCategory] = useState(null);
    const debounceTimer = useRef(null);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(val);
        }, 350);
    };

    const clearSearch = () => {
        setSearchInput("");
        setDebouncedSearch("");
    };

    const { data: categories, isLoading, isFetching, refetch } = useQuery({
        queryKey: ['categories', debouncedSearch],
        queryFn: async () => {
            const param = debouncedSearch.trim() ? `?search=${encodeURIComponent(debouncedSearch.trim())}` : '';
            const { data } = await axios.get(`http://localhost:5000/categories${param}`);
            return Array.isArray(data) ? data : [];
        },
    });

    const totalProductsCount = useMemo(() => {
        if (!Array.isArray(categories)) return 0;
        return categories.reduce((sum, c) => sum + (Number(c.productsCount ?? c.totalProducts) || 0), 0);
    }, [categories]);

    const totalStockCount = useMemo(() => {
        if (!Array.isArray(categories)) return 0;
        return categories.reduce((sum, c) => sum + (Number(c.totalStock) || 0), 0);
    }, [categories]);

    const handleDelete = (category) => {
        const linkedProducts = Number(category.productsCount ?? category.totalProducts) || 0;

        // Prevent deletion if products in catalog belong to this category
        if (linkedProducts > 0) {
            Swal.fire({
                title: "Cannot Delete Category",
                html: `<div class="text-left text-sm space-y-2">
                    <p><strong>"${category.name}"</strong> cannot be deleted because products in your catalog belong to this category:</p>
                    <ul class="list-disc pl-5 text-xs text-slate-600 space-y-1">
                        <li><strong>${linkedProducts}</strong> catalog product(s) currently assigned</li>
                    </ul>
                    <p class="text-xs text-rose-600 font-semibold pt-1">To protect your catalog integrity, categories with active products cannot be removed. Please reassign or delete the products first.</p>
                </div>`,
                icon: "warning",
                confirmButtonText: "Understood",
                confirmButtonColor: "#4f46e5",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        Swal.fire({
            title: "Delete Category?",
            text: `Are you sure you want to remove "${category.name}"? This action cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        }).then(async (result) => {
            if (result.isConfirmed) {
                const toastId = toast.loading("Deleting category...");
                try {
                    const { data } = await axios.delete(`http://localhost:5000/category/${category._id}`);
                    if (!data.acknowledged && !data.deletedCount) {
                        throw new Error("Failed to delete category");
                    }
                    toast.success("Category deleted successfully", { id: toastId });
                    refetch();
                } catch (error) {
                    toast.error(error?.response?.data?.message || error.message || "Failed to delete category", { id: toastId });
                }
            }
        });
    };

    return (
        <div className="space-y-6 p-4">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">Categories</h1>
                    <h2 className="text-sm font-normal text-base-content/60 mt-1">Manage and organize all your product categories, product counts, and stock levels</h2>
                </div>
                <AddCategory refetch={refetch} className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-4 bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-sm shadow-indigo-200 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150 active:scale-95 hover:shadow-md hover:shadow-indigo-200">
                    <Plus size={16} className="stroke-[2.5]" />
                    <span>Add Category</span>
                </AddCategory>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {debouncedSearch ? "Matching Categories" : "Total Categories"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{categories?.length || 0}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                        <FolderTree size={18} />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {debouncedSearch ? "Filtered Products" : "Catalog Products"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{totalProductsCount}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600 shrink-0">
                        <Layers size={18} />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {debouncedSearch ? "Filtered Stock" : "Total Items in Stock"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{totalStockCount} Units</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                        <Boxes size={18} />
                    </div>
                </div>
            </div>

            {/* Category Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Table Toolbar */}
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div className="relative w-full sm:w-80">
                        <input
                            type="text"
                            value={searchInput}
                            onChange={handleSearchChange}
                            placeholder="Search categories using API..."
                            className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
                        />
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        {searchInput && (
                            <button
                                type="button"
                                onClick={clearSearch}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        {isFetching && (
                            <span className="badge badge-sm bg-indigo-50 border-indigo-200 text-indigo-600 gap-1 font-medium">
                                <span className="loading loading-spinner loading-xs text-indigo-600" />
                                Searching...
                            </span>
                        )}
                        <span>
                            Showing <span className="font-bold text-slate-800">{categories?.length || 0}</span> {debouncedSearch ? "matching categories" : "categories"}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider">
                                <th className="w-12 text-center">S/N</th>
                                <th>Category</th>
                                <th>Description</th>
                                <th className="text-center">Products</th>
                                <th className="text-center">Live Stock</th>
                                <th>Created At</th>
                                <th className="text-center w-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={7} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <span className="loading loading-spinner loading-md text-indigo-600" />
                                            <span>Loading categories...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : !categories || categories.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <FolderTree size={24} />
                                            </div>
                                            <div>
                                                <p className="font-medium text-slate-700">No categories found</p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {debouncedSearch ? `No categories matched "${debouncedSearch}".` : "Click \"Add Category\" to register your first category."}
                                                </p>
                                                {!debouncedSearch && (
                                                    <AddCategory refetch={refetch} className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-sm shadow-indigo-200 rounded-xl px-3.5 gap-1.5 mt-2.5 cursor-pointer inline-flex items-center text-xs font-semibold">
                                                        <Plus size={15} className="stroke-[2.5]" />
                                                        <span>Add Category</span>
                                                    </AddCategory>
                                                )}
                                                {debouncedSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={clearSearch}
                                                        className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 mt-2"
                                                    >
                                                        Clear search
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                categories.map((category, index) => {
                                    const productsCount = Number(category.productsCount ?? category.totalProducts) || 0;
                                    const totalStock = Number(category.totalStock) || 0;
                                    const isDeletable = productsCount === 0;

                                    return (
                                        <tr key={category._id || index} className="hover:bg-slate-50/70 border-b border-slate-200/80 transition-colors">
                                            <th className="w-12 text-center font-normal text-slate-500">{index + 1}</th>
                                            <td className="min-w-[200px]">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                                                        <FolderTree size={18} />
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-900 leading-tight flex items-center gap-1.5">
                                                            <span>{category.name}</span>
                                                            {/* {!isDeletable && (
                                                                <span className="tooltip tooltip-right" data-tip="Active products linked (protected from deletion)">
                                                                    <ShieldAlert size={14} className="text-amber-500 shrink-0" />
                                                                </span>
                                                            )} */}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                                            {category._id ? `ID: ${String(category._id).slice(-6)}` : ""}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="max-w-xs">
                                                {category.description ? (
                                                    <span className="text-xs text-slate-600 line-clamp-2" title={category.description}>
                                                        {category.description}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>
                                            <td className="text-center">
                                                <span className="badge badge-sm bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold">
                                                    {productsCount} {productsCount === 1 ? 'Product' : 'Products'}
                                                </span>
                                            </td>
                                            <td className="text-center">
                                                {totalStock > 10 ? (
                                                    <span className="badge badge-sm badge-success/15 text-emerald-700 font-semibold border-emerald-200">
                                                        {totalStock} In Stock
                                                    </span>
                                                ) : totalStock > 0 ? (
                                                    <span className="badge badge-sm badge-warning/20 text-amber-700 font-semibold border-amber-200">
                                                        {totalStock} Low Stock
                                                    </span>
                                                ) : (
                                                    <span className="badge badge-sm bg-slate-100 text-slate-500 border-slate-200 font-medium">
                                                        0 Stock
                                                    </span>
                                                )}
                                            </td>
                                            <td className="text-xs text-slate-500 font-medium whitespace-nowrap">
                                                {category.createdAt || category.updatedAt
                                                    ? format(new Date(category.createdAt || category.updatedAt), "dd MMM yyyy")
                                                    : "—"}
                                            </td>
                                            <th className="text-center">
                                                <ActionDropdown>
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingCategory(category)}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg w-full text-left cursor-pointer"
                                                        >
                                                            <Edit size={15} /> Edit Category
                                                        </button>
                                                    </li>
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(category)}
                                                            className={`flex items-center gap-2 py-2 rounded-lg w-full text-left cursor-pointer ${!isDeletable
                                                                ? "text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                                                                : "text-rose-600 hover:bg-rose-50"
                                                                }`}
                                                            title={!isDeletable ? "Cannot delete: products assigned to this category" : "Delete category"}
                                                        >
                                                            <Trash2 size={15} /> Delete
                                                        </button>
                                                    </li>
                                                </ActionDropdown>
                                            </th>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Edit Category Modal */}
            {editingCategory && (
                <EditCategory
                    category={editingCategory}
                    isOpen={Boolean(editingCategory)}
                    onClose={() => setEditingCategory(null)}
                    refetch={refetch}
                />
            )}
        </div>
    );
};

export default Category;
