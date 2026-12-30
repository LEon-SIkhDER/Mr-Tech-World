"use client";
import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import toast from "react-hot-toast";
import { Search, X, Package, Barcode, Loader2, CornerDownLeft } from "lucide-react";
import axiosInstance from "@/app/lib/axiosInstance";
import customizeImageWidth from "@/app/lib/customizeImageWidth";

/**
 * Quick switcher search input for jumping directly to any product
 * by name, brand, model, barcode, or IMEI.
 */
const ProductQuickSearch = ({ currentProductId, onMatchCurrentProduct }) => {
    const router = useRouter();

    const [query, setQuery] = useState("");
    const [results, setResults] = useState([]);
    const [isOpen, setIsOpen] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    const containerRef = useRef(null);
    const inputRef = useRef(null);
    const debounceRef = useRef(null);
    const requestIdRef = useRef(0);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
            }
        };
    }, []);

    const fetchResults = async (term) => {
        const reqId = ++requestIdRef.current;
        try {
            const { data } = await axiosInstance.get("/products", {
                params: { search: term, limit: 8, page: 1 }
            });
            if (reqId !== requestIdRef.current) return [];
            const list = Array.isArray(data?.products) ? data.products : [];
            setResults(list);
            setHasSearched(true);
            setIsSearching(false);
            setActiveIndex(list.length > 0 ? 0 : -1);
            return list;
        } catch (err) {
            if (reqId === requestIdRef.current) {
                console.error("Quick product search failed:", err);
                setIsSearching(false);
                setHasSearched(true);
            }
            return [];
        }
    };

    const handleChange = (e) => {
        const val = e.target.value;
        setQuery(val);

        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }

        const trimmed = val.trim();
        if (!trimmed) {
            requestIdRef.current += 1;
            setResults([]);
            setIsOpen(false);
            setIsSearching(false);
            setHasSearched(false);
            setActiveIndex(-1);
            return;
        }

        setIsOpen(true);
        setIsSearching(true);
        debounceRef.current = setTimeout(() => {
            debounceRef.current = null;
            fetchResults(trimmed);
        }, 250);
    };

    const resetSearch = () => {
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }
        requestIdRef.current += 1;
        setQuery("");
        setResults([]);
        setIsOpen(false);
        setIsSearching(false);
        setHasSearched(false);
        setActiveIndex(-1);
    };

    const selectProduct = (item, rawQuery) => {
        const trimmed = (rawQuery ?? query).trim();
        resetSearch();

        if (String(item._id) === String(currentProductId)) {
            onMatchCurrentProduct?.(trimmed, item);
            return;
        }

        router.push(`/product/${item._id}`);
    };

    const findExactBarcode = (list, trimmed) => {
        const lower = trimmed.toLowerCase();
        return list.find((p) => {
            if (p.barcode && String(p.barcode).toLowerCase() === lower) return true;
            return Array.isArray(p.variants) && p.variants.some(
                (v) => v?.barcode && String(v.barcode).toLowerCase() === lower
            );
        });
    };

    const handleKeyDown = async (e) => {
        if (e.key === "ArrowDown") {
            if (!isOpen && results.length > 0) setIsOpen(true);
            if (results.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % results.length);
            }
            return;
        }

        if (e.key === "ArrowUp") {
            if (results.length > 0) {
                e.preventDefault();
                setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
            }
            return;
        }

        if (e.key === "Escape") {
            setIsOpen(false);
            return;
        }

        if (e.key === "Enter") {
            e.preventDefault();
            const trimmed = query.trim();
            if (!trimmed) return;

            let list = results;
            if (debounceRef.current || !hasSearched) {
                if (debounceRef.current) {
                    clearTimeout(debounceRef.current);
                    debounceRef.current = null;
                }
                setIsOpen(true);
                setIsSearching(true);
                list = await fetchResults(trimmed);
            }

            if (!list || list.length === 0) {
                toast.error(`No product found for "${trimmed}"`, { id: "product-quick-search" });
                return;
            }

            const chosen =
                findExactBarcode(list, trimmed) ||
                (list.length === 1 ? list[0] : null) ||
                (activeIndex >= 0 && list[activeIndex] ? list[activeIndex] : null) ||
                list[0];

            if (chosen) {
                selectProduct(chosen, trimmed);
            }
        }
    };

    const getMatchHint = (item, rawTerm) => {
        const lower = rawTerm.trim().toLowerCase();
        if (!lower) return null;

        const topBarcode = item.barcode ? String(item.barcode) : "";
        if (topBarcode && topBarcode.toLowerCase().includes(lower)) {
            return { type: "barcode", value: topBarcode };
        }

        const matchedVariant = Array.isArray(item.variants)
            ? item.variants.find((v) => v?.barcode && String(v.barcode).toLowerCase().includes(lower))
            : null;
        if (matchedVariant) {
            return { type: "barcode", value: matchedVariant.barcode };
        }

        const matchesText =
            (item.name && String(item.name).toLowerCase().includes(lower)) ||
            (item.brand && String(item.brand).toLowerCase().includes(lower)) ||
            (item.model && String(item.model).toLowerCase().includes(lower));

        if (!matchesText) {
            return { type: "imei", value: rawTerm.trim() };
        }

        return null;
    };

    return (
        <div ref={containerRef} className="relative w-full md:w-80 lg:w-96">
            <div className="relative flex items-center">
                <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onFocus={() => {
                        if (query.trim()) setIsOpen(true);
                    }}
                    placeholder="Search or scan name, barcode, or IMEI..."
                    aria-label="Quick switch product by name, barcode, or IMEI"
                    className="input input-sm h-9 w-full pl-9 pr-8 text-xs bg-white border border-slate-300 rounded-xl text-slate-800 placeholder:text-slate-400 shadow-2xs focus:border-blue-500 focus:outline-none"
                />
                {isSearching ? (
                    <Loader2
                        size={14}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-500 animate-spin pointer-events-none"
                    />
                ) : query ? (
                    <button
                        type="button"
                        onClick={() => {
                            resetSearch();
                            inputRef.current?.focus();
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                        <X size={14} />
                    </button>
                ) : null}
            </div>

            {isOpen && query.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 z-50 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                    {isSearching && results.length === 0 ? (
                        <div className="px-4 py-5 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 size={14} className="animate-spin text-blue-500" />
                            Searching products...
                        </div>
                    ) : results.length > 0 ? (
                        <>
                            <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                                {results.map((item, idx) => {
                                    const isCurrent = String(item._id) === String(currentProductId);
                                    const isInactive = item.status && item.status !== "active";
                                    const stockQty = Number(item.totalStock) || 0;
                                    const matchHint = getMatchHint(item, query);
                                    const isHighlighted = idx === activeIndex;
                                    const priceLabel =
                                        item.retailPriceRange?.formatted && item.retailPriceRange.formatted !== "N/A"
                                            ? item.retailPriceRange.formatted
                                            : null;

                                    return (
                                        <li key={item._id}>
                                            <button
                                                type="button"
                                                onMouseEnter={() => setActiveIndex(idx)}
                                                onClick={() => selectProduct(item, query)}
                                                className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                                                    isHighlighted ? "bg-blue-50/80" : "hover:bg-slate-50"
                                                }`}
                                            >
                                                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                                                    {item.image ? (
                                                        <Image
                                                            src={customizeImageWidth(item.image, 80)}
                                                            alt={item.name || "Product"}
                                                            width={36}
                                                            height={36}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <Package size={16} className="text-slate-400" />
                                                    )}
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="text-xs font-bold text-slate-900 truncate">
                                                            {item.name}
                                                        </span>
                                                        {isCurrent && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 shrink-0">
                                                                Current
                                                            </span>
                                                        )}
                                                        {isInactive && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                                                Inactive
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-slate-500">
                                                        <span className="truncate">
                                                            {[item.brand, item.model].filter(Boolean).join(" • ") || item.categoryName || "Product"}
                                                        </span>
                                                        {matchHint?.type === "barcode" && (
                                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                                                                <Barcode size={10} />
                                                                {matchHint.value}
                                                            </span>
                                                        )}
                                                        {matchHint?.type === "imei" && (
                                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 font-semibold text-[10px]">
                                                                <Barcode size={10} />
                                                                IMEI match
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="text-right shrink-0 space-y-0.5">
                                                    {priceLabel && (
                                                        <p className="text-xs font-bold text-slate-800">{priceLabel}</p>
                                                    )}
                                                    <span
                                                        className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                                            stockQty > 10
                                                                ? "bg-emerald-50 text-emerald-700"
                                                                : stockQty > 0
                                                                  ? "bg-amber-50 text-amber-700"
                                                                  : "bg-rose-50 text-rose-700"
                                                        }`}
                                                    >
                                                        {stockQty > 0 ? `${stockQty} in stock` : "Out of stock"}
                                                    </span>
                                                </div>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                                <span>↑↓ navigate • Esc close</span>
                                <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                                    <CornerDownLeft size={10} /> Enter to open
                                </span>
                            </div>
                        </>
                    ) : hasSearched ? (
                        <div className="px-4 py-5 text-center text-xs text-slate-500">
                            No products matching <span className="font-semibold text-slate-700">&ldquo;{query.trim()}&rdquo;</span>
                        </div>
                    ) : null}
                </div>
            )}
        </div>
    );
};

export default ProductQuickSearch;
