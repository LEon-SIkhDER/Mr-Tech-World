"use client";
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
    Bell,
    FileText,
    Monitor,
    Moon,
    Palette,
    ScanBarcode,
    Settings,
    Shield,
    Store,
    Sun,
    X,
} from 'lucide-react';

const subscribe = () => () => {};

const SettingsModal = ({ isOpen, onClose }) => {
    const modalRef = useRef(null);
    const isClient = useSyncExternalStore(subscribe, () => true, () => false);

    useEffect(() => {
        const dialog = modalRef.current;
        if (!dialog) return;

        if (isOpen && !dialog.open) {
            dialog.showModal();
        } else if (!isOpen && dialog.open) {
            dialog.close();
        }
    }, [isOpen]);

    if (!isClient) return null;

    return createPortal(
        <dialog
            ref={modalRef}
            onClose={() => onClose?.()}
            className="modal modal-middle backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px] p-4"
        >
            <div className="modal-box max-w-4xl w-full max-h-[90dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
                {/* ── Header ── */}
                <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <Settings size={20} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                                Settings
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Configure store details, POS defaults, invoices, appearance, and alerts.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onClose?.()}
                        aria-label="Close settings modal"
                        className="btn btn-sm btn-ghost btn-square text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* ── Body (Sidebar + Scrollable Content) ── */}
                <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                    {/* Section Navigation (pure anchor links — no JS state) */}
                    <nav
                        aria-label="Settings sections"
                        className="md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto"
                    >
                        <a
                            href="#settings-store"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 whitespace-nowrap shrink-0 transition-colors"
                        >
                            <Store size={15} aria-hidden="true" />
                            <span>Store Profile</span>
                        </a>
                        <a
                            href="#settings-pos"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                            <ScanBarcode size={15} aria-hidden="true" />
                            <span>POS &amp; Sales</span>
                        </a>
                        <a
                            href="#settings-invoice"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                            <FileText size={15} aria-hidden="true" />
                            <span>Invoice &amp; Receipt</span>
                        </a>
                        <a
                            href="#settings-appearance"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                            <Palette size={15} aria-hidden="true" />
                            <span>Appearance</span>
                        </a>
                        <a
                            href="#settings-notifications"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                            <Bell size={15} aria-hidden="true" />
                            <span>Notifications</span>
                        </a>
                        <a
                            href="#settings-security"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                            <Shield size={15} aria-hidden="true" />
                            <span>Security</span>
                        </a>
                    </nav>

                    {/* Scrollable Panels */}
                    <div className="flex-1 overflow-y-auto scroll-smooth px-6 py-5 space-y-8">
                        {/* 1. Store Profile */}
                        <section id="settings-store" aria-labelledby="settings-store-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-store-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <Store size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>Store Profile</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Business information displayed on invoices, receipts, and reports.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-shop-name"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Shop Name <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        id="settings-shop-name"
                                        type="text"
                                        defaultValue="Mr Tech World"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-shop-tagline"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Tagline / Branch
                                    </label>
                                    <input
                                        id="settings-shop-tagline"
                                        type="text"
                                        defaultValue="Main Showroom"
                                        placeholder="e.g. Main Showroom"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-shop-phone"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Business Phone
                                    </label>
                                    <input
                                        id="settings-shop-phone"
                                        type="tel"
                                        placeholder="+880 1XXX-XXXXXX"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all tabular-nums"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-shop-email"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Business Email
                                    </label>
                                    <input
                                        id="settings-shop-email"
                                        type="email"
                                        placeholder="support@mrtechworld.com"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-1.5 sm:col-span-2">
                                    <label
                                        htmlFor="settings-shop-address"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Store Address
                                    </label>
                                    <textarea
                                        id="settings-shop-address"
                                        rows={2}
                                        placeholder="Shop no, floor, market, city"
                                        className="textarea w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all resize-none"
                                    />
                                </div>
                            </div>
                        </section>

                        {/* 2. POS & Sales Defaults */}
                        <section id="settings-pos" aria-labelledby="settings-pos-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-pos-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <ScanBarcode size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>POS &amp; Sales Defaults</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Default billing values and checkout behavior at the counter.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-currency"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Currency
                                    </label>
                                    <select
                                        id="settings-currency"
                                        defaultValue="BDT"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="BDT">BDT (৳) — Bangladeshi Taka</option>
                                        <option value="USD">USD ($) — US Dollar</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-payment-method"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Default Payment Method
                                    </label>
                                    <select
                                        id="settings-payment-method"
                                        defaultValue="cash"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="cash">Cash</option>
                                        <option value="bkash">bKash</option>
                                        <option value="nagad">Nagad</option>
                                        <option value="card">Card</option>
                                        <option value="bank">Bank Transfer</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-tax"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Default Tax / VAT (%)
                                    </label>
                                    <input
                                        id="settings-tax"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.5"
                                        defaultValue="0"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none tabular-nums"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-low-stock"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Low Stock Threshold
                                    </label>
                                    <input
                                        id="settings-low-stock"
                                        type="number"
                                        min="1"
                                        defaultValue="5"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none tabular-nums"
                                    />
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 divide-y divide-slate-200 dark:divide-slate-700/70 overflow-hidden">
                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Auto-focus barcode scanner
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Keep cursor ready in the barcode input after clearing a sale.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Allow partial / due payments
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Let cashiers record sales with a remaining customer due balance.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Track IMEI &amp; serial numbers
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Require IMEI/serial capture on serialized devices during checkout.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>
                            </div>
                        </section>

                        {/* 3. Invoice & Receipt */}
                        <section id="settings-invoice" aria-labelledby="settings-invoice-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-invoice-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <FileText size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>Invoice &amp; Receipt</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Customize invoice numbering, paper size, and footer warranty text.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-invoice-prefix"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Invoice Prefix
                                    </label>
                                    <input
                                        id="settings-invoice-prefix"
                                        type="text"
                                        defaultValue="MTW-"
                                        className="input input-sm h-10 w-full px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-paper-size"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Print Paper Size
                                    </label>
                                    <select
                                        id="settings-paper-size"
                                        defaultValue="a4"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="a4">A4 Standard</option>
                                        <option value="80mm">Thermal 80mm</option>
                                        <option value="58mm">Thermal 58mm</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5 sm:col-span-2">
                                    <label
                                        htmlFor="settings-invoice-footer"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Warranty &amp; Footer Note
                                    </label>
                                    <textarea
                                        id="settings-invoice-footer"
                                        rows={2}
                                        defaultValue="Thank you for shopping with Mr Tech World. Original invoice is required for warranty claims."
                                        className="textarea w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none resize-none"
                                    />
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 divide-y divide-slate-200 dark:divide-slate-700/70 overflow-hidden">
                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Show shop logo on invoice
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Display the Mr Tech World emblem in the printed header.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Auto-open print preview after sale
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Automatically launch the invoice dialog when checkout completes.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>
                            </div>
                        </section>

                        {/* 4. Appearance */}
                        <section id="settings-appearance" aria-labelledby="settings-appearance-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-appearance-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <Palette size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>Appearance &amp; Format</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Select interface theme and preferred date/time display formats.
                                </p>
                            </div>

                            <fieldset className="space-y-2">
                                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    Theme Mode
                                </legend>
                                <div className="grid grid-cols-3 gap-3">
                                    <label className="relative cursor-pointer">
                                        <input
                                            type="radio"
                                            name="theme-mode"
                                            value="light"
                                            defaultChecked
                                            className="peer sr-only"
                                        />
                                        <div className="flex flex-col items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:peer-checked:bg-blue-950/50 peer-checked:text-blue-700 dark:peer-checked:text-blue-300 transition-all">
                                            <Sun size={18} aria-hidden="true" />
                                            <span className="text-xs font-semibold">Light</span>
                                        </div>
                                    </label>

                                    <label className="relative cursor-pointer">
                                        <input
                                            type="radio"
                                            name="theme-mode"
                                            value="dark"
                                            className="peer sr-only"
                                        />
                                        <div className="flex flex-col items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:peer-checked:bg-blue-950/50 peer-checked:text-blue-700 dark:peer-checked:text-blue-300 transition-all">
                                            <Moon size={18} aria-hidden="true" />
                                            <span className="text-xs font-semibold">Dark</span>
                                        </div>
                                    </label>

                                    <label className="relative cursor-pointer">
                                        <input
                                            type="radio"
                                            name="theme-mode"
                                            value="system"
                                            className="peer sr-only"
                                        />
                                        <div className="flex flex-col items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:peer-checked:bg-blue-950/50 peer-checked:text-blue-700 dark:peer-checked:text-blue-300 transition-all">
                                            <Monitor size={18} aria-hidden="true" />
                                            <span className="text-xs font-semibold">System</span>
                                        </div>
                                    </label>
                                </div>
                            </fieldset>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-date-format"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Date Format
                                    </label>
                                    <select
                                        id="settings-date-format"
                                        defaultValue="dd MMM yyyy"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="dd MMM yyyy">26 Dec 2026 (DD MMM YYYY)</option>
                                        <option value="dd/MM/yyyy">26/12/2026 (DD/MM/YYYY)</option>
                                        <option value="yyyy-MM-dd">2026-12-26 (YYYY-MM-DD)</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-time-format"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Time Format
                                    </label>
                                    <select
                                        id="settings-time-format"
                                        defaultValue="12h"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="12h">12-hour (01:30 PM)</option>
                                        <option value="24h">24-hour (13:30)</option>
                                    </select>
                                </div>
                            </div>
                        </section>

                        {/* 5. Notifications */}
                        <section id="settings-notifications" aria-labelledby="settings-notifications-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-notifications-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <Bell size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>Notifications &amp; Alerts</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Choose which operational reminders appear in the dashboard.
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 divide-y divide-slate-200 dark:divide-slate-700/70 overflow-hidden">
                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Low stock alerts
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Highlight items falling below your configured stock threshold.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Pending exchange repairs
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Notify when inbound exchanged phones are waiting for repair.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Customer due reminders
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Show unpaid customer balance alerts on the Overview page.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>

                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            New user sign-up alerts
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Alert admins when an invitation link is used to register.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>
                            </div>
                        </section>

                        {/* 6. Security */}
                        <section id="settings-security" aria-labelledby="settings-security-heading" className="space-y-4">
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                                <h4
                                    id="settings-security-heading"
                                    className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                                >
                                    <Shield size={16} aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
                                    <span>Security &amp; Access</span>
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Default invite-only access and session policies for your team.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-invite-expiry"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Invite Link Expiry
                                    </label>
                                    <select
                                        id="settings-invite-expiry"
                                        defaultValue="1h"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="1h">1 hour</option>
                                        <option value="6h">6 hours</option>
                                        <option value="24h">24 hours</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="settings-session-duration"
                                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                                    >
                                        Session Duration
                                    </label>
                                    <select
                                        id="settings-session-duration"
                                        defaultValue="7d"
                                        className="select select-sm h-10 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                                    >
                                        <option value="7d">7 days</option>
                                        <option value="14d">14 days</option>
                                        <option value="30d">30 days</option>
                                    </select>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 overflow-hidden">
                                <label className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Invite-only registration
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Require a valid one-time invite URL to create any new account.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        defaultChecked
                                        className="toggle toggle-sm toggle-primary shrink-0"
                                    />
                                </label>
                            </div>
                        </section>
                    </div>
                </div>

                {/* ── Sticky Footer ── */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 shrink-0">
                    <button
                        type="button"
                        className="btn btn-sm h-9 px-3 rounded-xl btn-ghost text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                    >
                        Reset Defaults
                    </button>

                    <div className="flex items-center gap-2.5 ml-auto">
                        <button
                            type="button"
                            onClick={() => onClose?.()}
                            className="btn btn-sm h-9 px-4 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="btn btn-sm h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white border-none font-semibold shadow-sm cursor-pointer"
                        >
                            Save Settings
                        </button>
                    </div>
                </div>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="submit" aria-label="Close modal">close</button>
            </form>
        </dialog>,
        document.body
    );
};

export default SettingsModal;
