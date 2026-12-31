"use client";
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { Edit, Eye, Package, Plus, Trash2, Search, X, FolderTree, Boxes, AlertCircle, ChevronLeft, ChevronRight, SlidersHorizontal, RotateCcw, Send, Trash, Power, ShoppingCart, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import customizeImageWidth from '@/app/lib/customizeImageWidth';
import ActionDropdown from '@/Components/ActionDropdown';
import DeleteProduct from './DeleteProduct';
import ToggleStatus from './ToggleStatus';
import EditProductModal from './EditProductModal';
import ReturnStatusBadge from '@/Components/Returns/ReturnStatusBadge';
import SendToSupplierModal from '@/Components/Modals/SendToSupplierModal';
import SettleSupplierReturnModal from '@/Components/Modals/SettleSupplierReturnModal';
import InfoTooltip from '@/Components/InfoTooltip';

const limit = 10;

const Products = () => {
    const queryClient = useQueryClient();
    const [editingProduct, setEditingProduct] = useState(null);
    const [sendSupplierRecords, setSendSupplierRecords] = useState(null);
    const [settleSupplierRecords, setSettleSupplierRecords] = useState(null);
    // Search & Filter State
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("all");
    const [selectedSupplier, setSelectedSupplier] = useState("all");
    const [selectedStockStatus, setSelectedStockStatus] = useState("all");
    const [sortOption, setSortOption] = useState("createdAt:desc");
    const [currentPage, setCurrentPage] = useState(1);
    const debounceTimer = useRef(null);

    // Debounce search input for instant, non-blocking API querying
    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(val);
            setCurrentPage(1);
        }, 350);
    };

    const clearSearch = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setCurrentPage(1);
    };

    useEffect(() => {
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, []);

    // Category options for filter combobox
    const { data: categories } = useQuery({
        queryKey: ["categoriesName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/categories/names");
            return Array.isArray(data) ? data : [];
        }
    });

    // Supplier options for filter combobox
    const { data: suppliers } = useQuery({
        queryKey: ["suppliersName"],
        queryFn: async () => {
            const { data } = await axiosInstance.get("/suppliers/names");
            return Array.isArray(data) ? data : [];
        }
    });

    // Parse sorting option
    const [sortBy, sortOrder] = useMemo(() => {
        const parts = sortOption.split(":");
        return [parts[0] || "createdAt", parts[1] || "desc"];
    }, [sortOption]);

    // Fetch paginated, filtered, sorted products
    const { data: productsData, isLoading, refetch } = useQuery({
        queryKey: ["products", debouncedSearch, selectedCategory, selectedSupplier, selectedStockStatus, sortBy, sortOrder, currentPage],
        queryFn: async () => {
            const params = new URLSearchParams();
            if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
            if (selectedCategory && selectedCategory !== "all") params.set("category", selectedCategory);
            if (selectedSupplier && selectedSupplier !== "all") params.set("supplierId", selectedSupplier);
            if (selectedStockStatus && selectedStockStatus !== "all") params.set("stockStatus", selectedStockStatus);
            if (sortBy) params.set("sortBy", sortBy);
            if (sortOrder) params.set("sortOrder", sortOrder);
            params.set("page", currentPage);
            params.set("limit", limit);

            const { data } = await axiosInstance.get(`/products?${params.toString()}`);
            return data;
        }
    });

    const products = useMemo(() => {
        return productsData?.products || (Array.isArray(productsData) ? productsData : []);
    }, [productsData]);
    const totalProductCounts = productsData?.totalProductCounts ?? products.length;
    const totalPages = productsData?.totalPages || Math.ceil((totalProductCounts || 0) / limit) || 1;

    const startIndex = totalProductCounts === 0 ? 0 : (currentPage - 1) * limit + 1;
    const endIndex = Math.min(totalProductCounts, currentPage * limit);

    const isFiltered = Boolean(debouncedSearch || (selectedCategory && selectedCategory !== "all") || (selectedSupplier && selectedSupplier !== "all") || (selectedStockStatus && selectedStockStatus !== "all"));

    const handleResetFilters = () => {
        setSearchInput("");
        setDebouncedSearch("");
        setSelectedCategory("all");
        setSelectedSupplier("all");
        setSelectedStockStatus("all");
        setSortOption("createdAt:desc");
        setCurrentPage(1);
    };

    // Calculate total stock on current visible page
    const visibleStockTotal = useMemo(() => {
        return products.reduce((acc, p) => acc + (Number(p.totalStock) || 0), 0);
    }, [products]);

    // Generate responsive pagination page range
    const paginationRange = useMemo(() => {
        const delta = 2;
        const range = [];
        const rangeWithDots = [];
        let l;

        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
                range.push(i);
            }
        }

        for (const i of range) {
            if (l) {
                if (i - l === 2) {
                    rangeWithDots.push(l + 1);
                } else if (i - l !== 1) {
                    rangeWithDots.push('...');
                }
            }
            rangeWithDots.push(i);
            l = i;
        }

        return rangeWithDots;
    }, [totalPages, currentPage]);

    return (
        <div className="space-y-6 p-4">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">Products</h1>
                    <h2 className="text-sm font-normal text-base-content/60 mt-1">
                        Manage your product catalog, live stock levels, variants, and pricing
                    </h2>
                </div>
                <Link
                    href="/add-product"
                    className="btn bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl inline-flex items-center gap-2 cursor-pointer transition-all duration-150 active:scale-95 hover:shadow-md"
                >
                    <Plus size={18} />
                    <span>Add Product</span>
                </Link>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {isFiltered ? "Matching Products" : "Catalog Products"}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{totalProductCounts}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Package size={18} />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Page Visible Stock
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{visibleStockTotal} Units</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                        <Boxes size={18} />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Categories Available
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5">{categories?.length || 0}</p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <FolderTree size={18} />
                    </div>
                </div>
            </div>

            {/* Products Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Table Toolbar */}
                <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 flex-1">
                        {/* Search Bar */}
                        <div className="relative w-full sm:w-72">
                            <input
                                type="text"
                                value={searchInput}
                                onChange={handleSearchChange}
                                placeholder="Search by name, brand, model, barcode..."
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

                        {/* Category Filter */}
                        <select
                            value={selectedCategory}
                            onChange={(e) => {
                                setSelectedCategory(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="max-w-[200px] select select-sm h-9 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                        >
                            <option value="all">All Categories</option>
                            {categories?.map((cat) => (
                                <option key={cat._id} value={cat._id}>
                                    {cat.name}
                                </option>
                            ))}
                        </select>

                        {/* Supplier Filter */}
                        <select
                            value={selectedSupplier}
                            onChange={(e) => {
                                setSelectedSupplier(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="max-w-[200px] select select-sm h-9 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                        >
                            <option value="all">All Suppliers</option>
                            {suppliers?.map((sup) => (
                                <option key={sup._id} value={sup._id}>
                                    {sup.name}
                                </option>
                            ))}
                        </select>

                        {/* Stock Status Filter */}
                        <select
                            value={selectedStockStatus}
                            onChange={(e) => {
                                setSelectedStockStatus(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="max-w-[200px] select select-sm h-9 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                        >
                            <option value="all">All Stock Status</option>
                            <option value="inStock">In Stock (&gt;0)</option>
                            <option value="lowStock">Low Stock (1-10)</option>
                            <option value="outOfStock">Out of Stock (0)</option>
                        </select>

                        {/* Sort Option */}
                        <select
                            value={sortOption}
                            onChange={(e) => {
                                setSortOption(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="max-w-[200px] select select-sm h-9 bg-slate-50 border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:bg-white focus:border-blue-500 focus:outline-none cursor-pointer"
                        >
                            <option value="createdAt:desc">Newest First</option>
                            <option value="createdAt:asc">Oldest First</option>
                            <option value="name:asc">Name (A-Z)</option>
                            <option value="name:desc">Name (Z-A)</option>
                            <option value="totalStock:desc">Stock: High to Low</option>
                            <option value="totalStock:asc">Stock: Low to High</option>
                        </select>

                        {/* Reset Filter Button */}
                        {isFiltered && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="btn btn-sm h-9 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-lg text-xs font-semibold gap-1 inline-flex items-center"
                                title="Reset all filters"
                            >
                                <RotateCcw size={13} />
                                <span className="hidden xl:inline">Reset</span>
                            </button>
                        )}
                    </div>

                    {/* Status Badge */}
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 shrink-0">
                        <span>
                            Showing <span className="font-bold text-slate-800">{totalProductCounts === 0 ? 0 : `${startIndex}-${endIndex}`}</span> of <span className="font-bold text-slate-800">{totalProductCounts}</span> products
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider">
                                <th className="w-12 text-center">S/N</th>
                                <th>Product</th>
                                <th>Category</th>
                                <th>Variants</th>
                                <th>
                                    <InfoTooltip text="Real-time available units in store across all variants and active stock batches.">
                                        Live Stock
                                    </InfoTooltip>
                                </th>
                                <th>
                                    <InfoTooltip text="Dealer / wholesale tier selling price used in POS.">
                                        Retail Price
                                    </InfoTooltip>
                                </th>
                                <th>
                                    <InfoTooltip text="Maximum Retail Price — standard selling price for walk-in customers.">
                                        MRP
                                    </InfoTooltip>
                                </th>
                                <th className="text-center w-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <span className="loading loading-spinner loading-md text-blue-600" />
                                            <span>Loading products with live stock...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : !products || products.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-16 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <Package size={24} />
                                            </div>
                                            <div>
                                                <p className="font-medium text-slate-700">No products found</p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {isFiltered
                                                        ? "No catalog items matched your active search or filters."
                                                        : 'Click "Add Product" to register your first catalog item.'}
                                                </p>
                                            </div>
                                            {isFiltered ? (
                                                <button
                                                    type="button"
                                                    onClick={handleResetFilters}
                                                    className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 mt-1"
                                                >
                                                    Clear filters
                                                </button>
                                            ) : (
                                                <Link
                                                    href="/add-product"
                                                    className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl px-3.5 gap-1.5 mt-2"
                                                >
                                                    <Plus size={15} />
                                                    <span>Add Product</span>
                                                </Link>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                products.map((product, index) => {
                                    const serialNumber = startIndex + index;
                                    const stock = Number(product.totalStock) || 0;
                                    const pendingSupplierQty = Number(product.pendingSupplierReturnQty) || 0;
                                    const sentToSupplierQty = Number(product.sentToSupplierQty) || 0;
                                    const damagedLossQty = Number(product.damagedLossQty) || 0;
                                    const pendingRecords = Array.isArray(product.pendingSupplierReturns)
                                        ? product.pendingSupplierReturns
                                        : [];
                                    const sentRecords = Array.isArray(product.sentSupplierReturns)
                                        ? product.sentSupplierReturns
                                        : [];
                                    const firstSentSupId = sentRecords[0]?.supplierIdStr || "";
                                    const takeBackHref = `/new-purchase?productId=${product._id}${
                                        firstSentSupId ? `&supplierId=${encodeURIComponent(firstSentSupId)}` : ""
                                    }`;
                                    const variantsCount = Number(product.variantsCount) || 0;
                                    const retailPrice = product.retailPriceRange?.formatted && product.retailPriceRange.formatted !== "N/A"
                                        ? product.retailPriceRange.formatted
                                        : "—";
                                    const mrpPrice = product.mrpRange?.formatted && product.mrpRange.formatted !== "N/A"
                                        ? product.mrpRange.formatted
                                        : "—";
                                    const isInactive = product?.status?.toLowerCase() === "inactive";

                                    return (
                                        <tr key={product._id || index} className="hover:bg-slate-50/70 border-b border-slate-200/80 transition-colors">
                                            <th className="text-center font-normal text-slate-500">{serialNumber}</th>
                                            <td className="min-w-[240px]">
                                                            
                                                <Link href={`/product/${product._id}`} className="cursor-pointer flex items-center gap-3">
                                                    <div className="avatar">
                                                        <div className="mask mask-squircle h-12 w-12 bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200/80">
                                                            {product.image ? (
                                                                <Image
                                                                    src={customizeImageWidth(product.image, 58)}
                                                                    alt={product.name || "Product image"}
                                                                    width={48}
                                                                    height={48}
                                                                    unoptimized
                                                                    className="h-full w-full object-cover"
                                                                />
                                                            ) : (
                                                                <Package size={22} className="text-slate-400 m-auto" />
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-900 leading-tight">{product.name}</div>
                                                        <div className="text-xs text-slate-500 mt-0.5">
                                                            {[product.brand, product.model].filter(Boolean).join(" • ") || "—"}
                                                        </div>
                                                        {Number(product.warranty) > 0 && (
                                                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                <ShieldCheck size={11} />
                                                                {product.warranty} Mo Warranty
                                                            </span>
                                                        )}
                                                    </div>
                                                </Link>
                                            </td>
                                            <td>
                                                <span className="badge badge-sm bg-slate-100 text-slate-700 border-slate-200 font-medium">
                                                    {product.categoryName || "Uncategorized"}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="badge badge-sm bg-blue-50 text-blue-700 border-blue-200 font-semibold">
                                                    {variantsCount} {variantsCount === 1 ? "Variant" : "Variants"}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="flex flex-col items-start gap-1">
                                                    {stock > 10 ? (
                                                        <span className="badge badge-sm badge-success/15 text-emerald-700 font-semibold border-emerald-200">
                                                            {stock} In Stock
                                                        </span>
                                                    ) : stock > 0 ? (
                                                        <span className="badge badge-sm badge-warning/20 text-amber-700 font-semibold border-amber-200">
                                                            {stock} Low Stock
                                                        </span>
                                                    ) : (
                                                        <span className="badge badge-sm bg-rose-50 text-rose-600 font-semibold border-rose-200">
                                                            Out of Stock
                                                        </span>
                                                    )}

                                                    {pendingSupplierQty > 0 && (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <ReturnStatusBadge
                                                                status="pending_supplier_return"
                                                                count={pendingSupplierQty}
                                                            />
                                                            {pendingRecords.length > 0 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSendSupplierRecords(pendingRecords)}
                                                                    className="btn btn-xs h-5 min-h-0 px-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white border-none text-[10px] font-bold gap-1 cursor-pointer"
                                                                >
                                                                    <Send size={10} /> Send
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}

                                                    {sentToSupplierQty > 0 && (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <ReturnStatusBadge
                                                                status="sent_to_supplier"
                                                                count={sentToSupplierQty}
                                                            />
                                                            <Link
                                                                href={takeBackHref}
                                                                className="btn btn-xs h-5 min-h-0 px-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white border-none text-[10px] font-bold gap-1"
                                                            >
                                                                <ShoppingCart size={10} /> Take Back
                                                            </Link>
                                                        </div>
                                                    )}

                                                    {damagedLossQty > 0 && (
                                                        <ReturnStatusBadge
                                                            status="damaged_loss"
                                                            count={damagedLossQty}
                                                        />
                                                    )}
                                                </div>
                                            </td>
                                            <td className="text-xs text-slate-600 font-medium">
                                                {retailPrice}
                                            </td>
                                            <td className="font-bold text-slate-800 text-sm">
                                                {mrpPrice}
                                            </td>
                                            <th className="text-center">
                                                <ActionDropdown>
                                                    <li>
                                                        <Link
                                                            href={`/product/${product._id}`}
                                                            className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg"
                                                        >
                                                            <Eye size={15} /> View Details
                                                        </Link>
                                                    </li>
                                                    {pendingSupplierQty > 0 && pendingRecords.length > 0 && (
                                                        <li>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSendSupplierRecords(pendingRecords)}
                                                                className="flex items-center gap-2 py-2 w-full text-indigo-700 hover:bg-indigo-50 rounded-lg cursor-pointer text-left font-semibold"
                                                            >
                                                                <Send size={15} /> Send to Supplier ({pendingSupplierQty})
                                                            </button>
                                                        </li>
                                                    )}
                                                    {sentToSupplierQty > 0 && sentRecords.length > 0 && (
                                                        <>
                                                            <li>
                                                                <Link
                                                                    href={takeBackHref}
                                                                    className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg font-semibold"
                                                                >
                                                                    <ShoppingCart size={15} /> Take Back ({sentToSupplierQty})
                                                                </Link>
                                                            </li>
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSettleSupplierRecords(sentRecords)}
                                                                    className="flex items-center gap-2 py-2 w-full text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer text-left font-semibold"
                                                                >
                                                                    <RotateCcw size={15} /> Refund / Refused
                                                                </button>
                                                            </li>
                                                        </>
                                                    )}
                                                    {product.isExchange !== true && (
                                                        <li>
                                                            <Link
                                                                href={`/new-purchase?productId=${product._id}`}
                                                                className="flex items-center gap-2 py-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                                                            >
                                                                <ShoppingCart size={15} /> Purchase Product
                                                            </Link>
                                                        </li>
                                                    )}
                                                    <li>
                                                        {product.isExchange === true ? (
                                                            <Link
                                                                href={product.exchangeNo ? `/all-exchange/${product.exchangeNo}/edit` : "/all-exchange"}
                                                                className="flex items-center gap-2 py-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                                                            >
                                                                <Edit size={15} /> Edit Exchange
                                                            </Link>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingProduct(product)}
                                                                className="flex items-center gap-2 py-2 w-full text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer text-left"
                                                            >
                                                                <Edit size={15} /> Edit Product
                                                            </button>
                                                        )}
                                                    </li>
                                                    <li>
                                                        <ToggleStatus
                                                            productId={product._id}
                                                            currentStatus={product.status}
                                                            productName={product.name}
                                                            refetch={refetch}
                                                            className={`flex items-center gap-2 py-2 w-full rounded-lg cursor-pointer text-left transition-colors ${
                                                                isInactive
                                                                    ? "text-emerald-600 hover:bg-emerald-50"
                                                                    : "text-amber-600 hover:bg-amber-50"
                                                            }`}
                                                        >
                                                            <Power size={15} /> {isInactive ? "Activate" : "Deactivate"}
                                                        </ToggleStatus>
                                                    </li>
                                                    <li>
                                                        <DeleteProduct id={product._id} productName={product.name} refetch={refetch} className="flex items-center gap-2 py-2 w-full hover:bg-rose-50 text-rose-600 rounded-lg cursor-pointer text-left">
                                                            <Trash size={15} /> Delete
                                                        </DeleteProduct>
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

                {/* Pagination Footer */}
                {totalPages > 1 && (
                    <div className="p-3.5 border-t border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div className="text-xs text-slate-500 font-medium">
                            Showing <span className="font-bold text-slate-800">{startIndex}</span> to{" "}
                            <span className="font-bold text-slate-800">{endIndex}</span> of{" "}
                            <span className="font-bold text-slate-800">{totalProductCounts}</span> products
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium cursor-pointer"
                            >
                                <ChevronLeft size={14} />
                                <span className="hidden sm:inline">Prev</span>
                            </button>

                            <div className="flex items-center gap-1">
                                {paginationRange.map((item, idx) => {
                                    if (item === '...') {
                                        return (
                                            <span key={`dots-${idx}`} className="px-1 text-slate-400 text-xs font-bold">
                                                ...
                                            </span>
                                        );
                                    }
                                    const pageNum = Number(item);
                                    const isActive = currentPage === pageNum;
                                    return (
                                        <button
                                            key={pageNum}
                                            type="button"
                                            onClick={() => setCurrentPage(pageNum)}
                                            className={`btn btn-xs h-7 w-7 p-0 rounded-lg border font-bold text-xs cursor-pointer ${isActive
                                                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                type="button"
                                disabled={currentPage >= totalPages}
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className="btn btn-xs h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-40 disabled:bg-slate-50 gap-1 font-medium cursor-pointer"
                            >
                                <span className="hidden sm:inline">Next</span>
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <EditProductModal
                key={editingProduct?._id || "closed"}
                product={editingProduct}
                isOpen={Boolean(editingProduct)}
                onClose={() => setEditingProduct(null)}
                onUpdated={async () => {
                    queryClient.invalidateQueries({ queryKey: ["products"] });
                    queryClient.invalidateQueries({ queryKey: ["product-details"] });
                    queryClient.invalidateQueries({ queryKey: ["productsName"] });
                    queryClient.invalidateQueries({ queryKey: ["products-for-exchange-target"] });
                    queryClient.invalidateQueries({ queryKey: ["purchases-report"] });
                    await refetch();
                }}
            />
            <SendToSupplierModal
                key={
                    sendSupplierRecords
                        ? `prod-send-${sendSupplierRecords[0]?._id}`
                        : "prod-send-closed"
                }
                isOpen={Boolean(sendSupplierRecords)}
                onClose={() => setSendSupplierRecords(null)}
                initialRecords={sendSupplierRecords}
                onSent={() => refetch()}
            />
            <SettleSupplierReturnModal
                key={
                    settleSupplierRecords
                        ? `prod-ret-${settleSupplierRecords[0]?._id}`
                        : "prod-ret-closed"
                }
                isOpen={Boolean(settleSupplierRecords)}
                onClose={() => setSettleSupplierRecords(null)}
                returnRecords={settleSupplierRecords}
                onSettled={() => refetch()}
            />
        </div>
    );
};

export default Products;
