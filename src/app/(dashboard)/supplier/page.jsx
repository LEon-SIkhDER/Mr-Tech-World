"use client";
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { format } from 'date-fns';
import showSwal from '@/utils/showSwal';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { Plus, Edit, Eye, Trash2, Users, Search, Boxes, Layers, Phone, Mail, MapPin, X, ShieldAlert, RotateCcw, CreditCard, Wallet } from 'lucide-react';
import AddSupplier from './AddSupplier';
import EditSupplier from './EditSupplier';
import ActionDropdown from '@/Components/ActionDropdown';
import PaySupplierDueModal from '@/Components/Modals/PaySupplierDueModal';

const Supplier = () => {
    const queryClient = useQueryClient();
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [editingSupplier, setEditingSupplier] = useState(null);
    const [payDueSupplier, setPayDueSupplier] = useState(null);
    const debounceTimer = useRef(null);

    // Debounce search input for fast, non-blocking API querying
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

    useEffect(() => {
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, []);

    // Fetch suppliers via API with live search support
    const { data: suppliers, isLoading, refetch } = useQuery({
        queryKey: ['suppliers', debouncedSearch],
        queryFn: async () => {
            const url = debouncedSearch.trim()
                ? `/suppliers?search=${encodeURIComponent(debouncedSearch.trim())}`
                : '/suppliers';
            const { data } = await axiosInstance.get(url);
            return Array.isArray(data) ? data : [];
        },
    });

    // Summary metrics calculations
    const totalSuppliedProducts = useMemo(() => {
        if (!Array.isArray(suppliers)) return 0;
        return suppliers.reduce((sum, s) => sum + (Number(s.productsCount ?? s.totalProducts) || 0), 0);
    }, [suppliers]);

    const totalStockCount = useMemo(() => {
        if (!Array.isArray(suppliers)) return 0;
        return suppliers.reduce((sum, s) => sum + (Number(s.totalStock) || 0), 0);
    }, [suppliers]);

    // Handle Delete: Prevent deletion if products were brought from this supplier
    const handleDelete = (supplier) => {
        const linkedProducts = Number(supplier.productsCount ?? supplier.totalProducts) || 0;
        const linkedPurchases = Number(supplier.purchasesCount) || 0;

        // If products or purchases are linked to this supplier, block deletion
        if (linkedProducts > 0 || linkedPurchases > 0) {
            showSwal({
                title: "Cannot Delete Supplier",
                html: `<div class="text-left text-sm space-y-2">
                    <p><strong>"${supplier.name}"</strong> cannot be deleted because products in your inventory were brought from this supplier:</p>
                    <ul class="list-disc pl-5 text-xs text-slate-600 space-y-1">
                        ${linkedProducts > 0 ? `<li><strong>${linkedProducts}</strong> catalog product(s) linked</li>` : ""}
                        ${linkedPurchases > 0 ? `<li><strong>${linkedPurchases}</strong> purchase invoice(s) on file</li>` : ""}
                    </ul>
                    <p class="text-xs text-rose-600 font-semibold pt-1">To protect your inventory records and purchase history, suppliers with active products cannot be removed.</p>
                </div>`,
                icon: "warning",
                confirmButtonText: "Understood",
                confirmButtonColor: "#2563eb",
                scrollbarPadding: false,
                heightAuto: false,
            });
            return;
        }

        // Safe deletion flow for suppliers without linked products
        showSwal({
            title: "Delete Supplier?",
            text: `Are you sure you want to remove "${supplier.name}"? This action cannot be undone.`,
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
                const toastId = toast.loading("Deleting supplier...");
                try {
                    const { data } = await axiosInstance.delete(`/supplier/${supplier._id}`);
                    if (!data.acknowledged && !data.deletedCount) {
                        throw new Error("Failed to delete supplier");
                    }
                    toast.success("Supplier deleted successfully", { id: toastId });
                    refetch();
                } catch (error) {
                    toast.error(error?.response?.data?.message || error.message || "Failed to delete supplier", { id: toastId });
                }
            }
        });
    };

    return (
        <div className="space-y-6 p-4">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">Suppliers</h1>
                    <h2 className="text-sm font-normal text-base-content/60 mt-1">Manage all vendors, supplied catalog products, and incoming inventory stock</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                        href="/supplier/payments"
                        className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-4 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150"
                    >
                        <Wallet size={16} className="text-emerald-600" />
                        <span>Payment History</span>
                    </Link>
                    <AddSupplier refetch={refetch} className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-4 bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150 active:scale-95 hover:shadow-md hover:shadow-blue-200">
                        <Plus size={16} className="stroke-[2.5]" />
                        <span>Add Supplier</span>
                    </AddSupplier>
                </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {debouncedSearch ? "Matching Suppliers" : "Total Suppliers"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{suppliers?.length || 0}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Users size={18} />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {debouncedSearch ? "Filtered Products" : "Supplied Products"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{totalSuppliedProducts}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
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

            {/* Supplier Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Table Toolbar */}
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div className="relative w-full sm:w-80">
                        <input
                            type="text"
                            value={searchInput}
                            onChange={handleSearchChange}
                            placeholder="Search suppliers by name, phone, contact..."
                            className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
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
                        <span>
                            Showing <span className="font-bold text-slate-800">{suppliers?.length || 0}</span> {debouncedSearch ? "matching suppliers" : "suppliers"}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider">
                                <th className="w-12 text-center">S/N</th>
                                <th>Supplier Name</th>
                                <th>Contact Person</th>
                                <th>Phone</th>
                                <th>Email</th>
                                <th className="text-center">Products</th>
                                <th className="text-center">Live Stock</th>
                                <th>Address</th>
                                {/* <th>Notes</th> */}
                                <th>Updated</th>
                                <th className="text-center w-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={11} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <span className="loading loading-spinner loading-md text-blue-600" />
                                            <span>Loading suppliers...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : !suppliers || suppliers.length === 0 ? (
                                <tr>
                                    <td colSpan={11} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <Users size={24} />
                                            </div>
                                            <div>
                                                <p className="font-medium text-slate-700">No suppliers found</p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {debouncedSearch ? `No suppliers matched "${debouncedSearch}".` : "Click \"Add Supplier\" to register your first vendor."}
                                                </p>
                                                {!debouncedSearch && (
                                                    <AddSupplier refetch={refetch} className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl px-3.5 gap-1.5 mt-2.5 cursor-pointer inline-flex items-center text-xs font-semibold">
                                                        <Plus size={15} className="stroke-[2.5]" />
                                                        <span>Add Supplier</span>
                                                    </AddSupplier>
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
                                suppliers.map((supplier, index) => {
                                    const productsCount = Number(supplier.productsCount ?? supplier.totalProducts) || 0;
                                    const totalStock = Number(supplier.totalStock) || 0;
                                    const pendingReturnUnits = Number(supplier.pendingReturnUnits) || 0;
                                    const totalDue = Number(supplier.totalDue) || 0;
                                    const isDeletable = productsCount === 0 && (Number(supplier.purchasesCount) || 0) === 0;

                                    return (
                                        <tr key={supplier._id || index} className="hover:bg-slate-50/70 border-b border-slate-200/80 transition-colors">
                                            <th className="w-12 text-center font-normal text-slate-500">{index + 1}</th>
                                            <td className="min-w-[200px]">
                                                <Link href={`/supplier/${supplier._id}`} className="flex items-center gap-3 group cursor-pointer">
                                                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center text-blue-600 shrink-0 font-bold text-xs transition-colors">
                                                        {supplier.name?.slice(0, 2).toUpperCase() || "SU"}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-900 group-hover:text-blue-600 leading-tight flex flex-wrap items-center gap-1.5 transition-colors">
                                                            <span>{supplier.name}</span>
                                                            {pendingReturnUnits > 0 && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                                                                    <RotateCcw size={10} />
                                                                    {pendingReturnUnits} Pending Return
                                                                </span>
                                                            )}
                                                            {totalDue > 0 && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 font-mono tabular-nums">
                                                                    Due ৳{totalDue.toLocaleString("en-BD", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                                            {supplier._id ? `ID: ${String(supplier._id).slice(-6)}` : ""}
                                                        </div>
                                                    </div>
                                                </Link>
                                            </td>

                                            <td>
                                                {supplier.contactPerson ? (
                                                    <span className="text-xs font-medium text-slate-700">
                                                        {supplier.contactPerson}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>

                                            <td>
                                                {supplier.phone ? (
                                                    <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-700">
                                                        <Phone size={12} className="text-slate-400 shrink-0" />
                                                        {supplier.phone}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>

                                            <td>
                                                {supplier.email ? (
                                                    <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                                                        <Mail size={12} className="text-slate-400 shrink-0" />
                                                        {supplier.email}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>

                                            <td className="text-center">
                                                <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold">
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

                                            <td className="max-w-[200px] text-xs text-slate-600">
                                                {supplier.address ? (
                                                    <span className="line-clamp-1 inline-flex items-center gap-1" title={supplier.address}>
                                                        <MapPin size={12} className="text-slate-400 shrink-0" />
                                                        {supplier.address}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300 italic text-xs">—</span>
                                                )}
                                            </td>

                                            {/* <td className="max-w-xs truncate text-xs text-slate-600">
                                                {supplier.notes || <span className="text-slate-300 italic text-xs">—</span>}
                                            </td> */}

                                            <td className="text-xs text-slate-500 font-medium whitespace-nowrap">
                                                {supplier.updatedAt || supplier.createdAt
                                                    ? format(new Date(supplier.updatedAt || supplier.createdAt), "dd MMM yyyy")
                                                    : "—"}
                                            </td>

                                            <th className="text-center">
                                                <ActionDropdown>
                                                    <li>
                                                        <Link
                                                            href={`/supplier/${supplier._id}`}
                                                            className="flex items-center gap-2 py-2 text-blue-600 hover:bg-blue-50 rounded-lg w-full text-left cursor-pointer font-semibold"
                                                        >
                                                            <Eye size={15} /> View Details
                                                        </Link>
                                                    </li>
                                                    {totalDue > 0 && (
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setPayDueSupplier(supplier)}
                                                                className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg w-full text-left cursor-pointer font-semibold"
                                                            >
                                                                <CreditCard size={15} /> Pay Due
                                                            </button>
                                                        </li>
                                                    )}
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingSupplier(supplier)}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg w-full text-left cursor-pointer"
                                                        >
                                                            <Edit size={15} /> Edit Supplier
                                                        </button>
                                                    </li>
                                                    <li>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(supplier)}
                                                            className={`flex items-center gap-2 py-2 rounded-lg w-full text-left cursor-pointer ${!isDeletable
                                                                ? "text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                                                                : "text-rose-600 hover:bg-rose-50"
                                                                }`}
                                                            title={!isDeletable ? "Cannot delete: products brought from this supplier" : "Delete supplier"}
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

            {/* Edit Supplier Modal */}
            {editingSupplier && (
                <EditSupplier
                    supplier={editingSupplier}
                    isOpen={Boolean(editingSupplier)}
                    onClose={() => setEditingSupplier(null)}
                    refetch={refetch}
                />
            )}

            {/* Pay Supplier Due Modal */}
            {payDueSupplier && (
                <PaySupplierDueModal
                    key={`sup-list-pay-${payDueSupplier._id}-${payDueSupplier.totalDue || 0}`}
                    isOpen={Boolean(payDueSupplier)}
                    supplier={payDueSupplier}
                    onClose={() => setPayDueSupplier(null)}
                    onPaid={async () => {
                        await Promise.all([
                            queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
                            queryClient.invalidateQueries({ queryKey: ["supplier-details", payDueSupplier._id] }),
                            queryClient.invalidateQueries({ queryKey: ["supplier-payments"] }),
                            queryClient.invalidateQueries({ queryKey: ["purchases-report"] }),
                            queryClient.invalidateQueries({ queryKey: ["purchase-details"] }),
                            queryClient.invalidateQueries({ queryKey: ["overview-dashboard"] }),
                        ]);
                        await refetch();
                    }}
                />
            )}
        </div>
    );
};

export default Supplier;
