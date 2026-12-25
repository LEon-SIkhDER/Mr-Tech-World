import React from 'react';

const SIDEBAR_SKELETON_ITEMS = [
    { width: 'w-16', active: true, hasChevron: false },   // Overview
    { width: 'w-24', active: false, hasChevron: false },  // Point Of Sales
    { width: 'w-20', active: false, hasChevron: false },  // Categories
    { width: 'w-16', active: false, hasChevron: false },  // Suppliers
    { width: 'w-16', active: false, hasChevron: true },   // Products
    { width: 'w-16', active: false, hasChevron: true },   // Purchase
    { width: 'w-20', active: false, hasChevron: false },  // Sales Report
    { width: 'w-16', active: false, hasChevron: true },   // Exchange
    { width: 'w-10', active: false, hasChevron: false },  // User
];

const Authenticating = () => {
    return (
        <div className="min-h-screen bg-base-100 flex flex-col relative overflow-hidden">
            {/* 1. Top high-speed indeterminate progress bar */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-base-200 overflow-hidden z-50">
                <div className="h-full bg-blue-600 rounded-full animate-pulse w-3/4"></div>
            </div>

            <div className="drawer lg:drawer-open min-h-screen">
                <input id="skeleton-drawer" type="checkbox" className="drawer-toggle" />

                {/* ── Main Content Skeleton (Matches OverviewPage) ── */}
                <div className="drawer-content flex flex-col dark:bg-[#0b1120]">
                    <main className="flex-1">
                        <div className="p-1 sm:p-2 lg:p-4 space-y-6">

                            {/* Top Header Skeleton */}
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-base-200">
                                <div className="flex items-center gap-2.5">
                                    <div className="skeleton w-[42px] h-[42px] rounded-xl shrink-0"></div>
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <div className="skeleton h-7 w-56 sm:w-72 rounded-lg"></div>
                                            <div className="skeleton h-5 w-16 rounded-full"></div>
                                        </div>
                                        <div className="skeleton h-3.5 w-72 sm:w-96 rounded-md opacity-60"></div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                                    <div className="skeleton h-9 w-36 rounded-xl"></div>
                                    <div className="skeleton h-9 w-24 rounded-xl"></div>
                                    <div className="skeleton h-9 w-28 rounded-xl"></div>
                                </div>
                            </div>

                            {/* Row 1: 5 Daily KPI Stat Cards Skeleton */}
                            <div>
                                <div className="mb-3 px-1">
                                    <div className="skeleton h-3.5 w-52 rounded-md opacity-60"></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                                    {[1, 2, 3, 4, 5].map((i) => (
                                        <div key={i} className="bg-base-100 rounded-2xl p-4 border border-base-200 shadow-xs flex flex-col justify-between">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="skeleton h-4 w-16 rounded-md"></div>
                                                    <div className="skeleton h-7 w-28 rounded-md mt-2"></div>
                                                    <div className="skeleton h-3 w-32 rounded-md mt-1.5 opacity-60"></div>
                                                </div>
                                                <div className="skeleton w-10 h-10 rounded-xl shrink-0"></div>
                                            </div>
                                            <div className="mt-3 pt-2.5 border-t border-base-200 flex items-center justify-between gap-2">
                                                <div className="skeleton h-5 w-24 rounded-md"></div>
                                                <div className="skeleton h-3 w-16 rounded-md opacity-60"></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Row 2: Sales Velocity Chart (7 cols) + Today's Sold Products Feed (5 cols) */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                                {/* 2A: Sales Velocity & Revenue Trend Card */}
                                <div className="lg:col-span-7 bg-base-100 rounded-2xl border border-base-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-base-200">
                                        <div className="space-y-1.5">
                                            <div className="skeleton h-5 w-52 rounded-md"></div>
                                            <div className="skeleton h-3 w-64 rounded-md opacity-60"></div>
                                        </div>
                                        <div className="skeleton h-8 w-44 rounded-xl self-start sm:self-auto"></div>
                                    </div>

                                    {/* 4-column period summary strip */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-b border-base-200">
                                        {[1, 2, 3, 4].map((col) => (
                                            <div key={col} className="space-y-1.5">
                                                <div className="skeleton h-2.5 w-20 rounded-md opacity-60"></div>
                                                <div className="skeleton h-5 w-24 rounded-md"></div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Hover info bar + SVG chart area + legend */}
                                    <div className="pt-3 space-y-3">
                                        <div className="skeleton h-8 w-full rounded-xl"></div>
                                        <div className="skeleton h-48 sm:h-56 w-full rounded-xl opacity-80"></div>
                                        <div className="pt-2 border-t border-base-200 flex items-center justify-between">
                                            <div className="flex items-center gap-4">
                                                <div className="skeleton h-3.5 w-20 rounded-md"></div>
                                                <div className="skeleton h-3.5 w-20 rounded-md"></div>
                                            </div>
                                            <div className="skeleton h-3 w-32 rounded-md opacity-60"></div>
                                        </div>
                                    </div>
                                </div>

                                {/* 2B: Today's Sold Products Feed */}
                                <div className="lg:col-span-5 bg-base-100 rounded-2xl border border-base-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-center justify-between pb-3 border-b border-base-200">
                                            <div className="space-y-1.5">
                                                <div className="skeleton h-5 w-44 rounded-md"></div>
                                                <div className="skeleton h-3 w-48 rounded-md opacity-60"></div>
                                            </div>
                                            <div className="skeleton h-5 w-20 rounded-full"></div>
                                        </div>

                                        <div className="skeleton h-9 w-full rounded-xl my-3"></div>

                                        <div className="space-y-2.5">
                                            {[1, 2, 3, 4].map((row) => (
                                                <div key={row} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-base-200">
                                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                        <div className="skeleton w-10 h-10 rounded-lg shrink-0"></div>
                                                        <div className="space-y-1.5 flex-1 min-w-0">
                                                            <div className="skeleton h-3.5 w-36 max-w-full rounded-md"></div>
                                                            <div className="skeleton h-2.5 w-24 rounded-md opacity-60"></div>
                                                        </div>
                                                    </div>
                                                    <div className="space-y-1.5 flex flex-col items-end shrink-0">
                                                        <div className="skeleton h-3.5 w-16 rounded-md"></div>
                                                        <div className="skeleton h-2.5 w-12 rounded-md opacity-60"></div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="pt-3 mt-3 border-t border-base-200 flex justify-end">
                                        <div className="skeleton h-3.5 w-32 rounded-md"></div>
                                    </div>
                                </div>
                            </div>

                            {/* Row 3: Overall Store Operations & Inventory Alerts Triple Grid */}
                            <div>
                                <div className="mb-3 px-1">
                                    <div className="skeleton h-3.5 w-60 rounded-md opacity-60"></div>
                                </div>
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    {/* 3A: Top Selling Products */}
                                    <div className="bg-base-100 rounded-2xl border border-base-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between pb-3 border-b border-base-200">
                                                <div className="space-y-1.5">
                                                    <div className="skeleton h-5 w-40 rounded-md"></div>
                                                    <div className="skeleton h-3 w-44 rounded-md opacity-60"></div>
                                                </div>
                                                <div className="skeleton h-5 w-16 rounded-full"></div>
                                            </div>
                                            <div className="space-y-3 mt-3">
                                                {[1, 2, 3, 4].map((row) => (
                                                    <div key={row} className="p-2.5 rounded-xl border border-base-200">
                                                        <div className="flex items-center justify-between gap-3">
                                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                                <div className="skeleton w-5 h-5 rounded-full shrink-0"></div>
                                                                <div className="skeleton w-8 h-8 rounded-lg shrink-0"></div>
                                                                <div className="space-y-1.5 flex-1 min-w-0">
                                                                    <div className="skeleton h-3.5 w-28 max-w-full rounded-md"></div>
                                                                    <div className="skeleton h-2.5 w-16 rounded-md opacity-60"></div>
                                                                </div>
                                                            </div>
                                                            <div className="space-y-1.5 flex flex-col items-end shrink-0">
                                                                <div className="skeleton h-3.5 w-16 rounded-md"></div>
                                                                <div className="skeleton h-2.5 w-12 rounded-md opacity-60"></div>
                                                            </div>
                                                        </div>
                                                        <div className="skeleton h-1.5 w-full rounded-full mt-2"></div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="pt-3 mt-3 border-t border-base-200 flex justify-end">
                                            <div className="skeleton h-3.5 w-36 rounded-md"></div>
                                        </div>
                                    </div>

                                    {/* 3B: Recent Invoices */}
                                    <div className="bg-base-100 rounded-2xl border border-base-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between pb-3 border-b border-base-200">
                                                <div className="space-y-1.5">
                                                    <div className="skeleton h-5 w-36 rounded-md"></div>
                                                    <div className="skeleton h-3 w-44 rounded-md opacity-60"></div>
                                                </div>
                                                <div className="skeleton h-5 w-20 rounded-full"></div>
                                            </div>
                                            <div className="space-y-2.5 mt-3">
                                                {[1, 2, 3, 4].map((row) => (
                                                    <div key={row} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-base-200">
                                                        <div className="space-y-1.5 min-w-0 flex-1">
                                                            <div className="flex items-center gap-2">
                                                                <div className="skeleton h-3.5 w-20 rounded-md"></div>
                                                                <div className="skeleton h-4 w-12 rounded-full"></div>
                                                            </div>
                                                            <div className="skeleton h-2.5 w-40 max-w-full rounded-md opacity-60"></div>
                                                        </div>
                                                        <div className="space-y-1.5 flex flex-col items-end shrink-0">
                                                            <div className="skeleton h-3.5 w-16 rounded-md"></div>
                                                            <div className="skeleton h-2.5 w-20 rounded-md opacity-60"></div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="pt-3 mt-3 border-t border-base-200 flex justify-end">
                                            <div className="skeleton h-3.5 w-36 rounded-md"></div>
                                        </div>
                                    </div>

                                    {/* 3C: Action Required */}
                                    <div className="bg-base-100 rounded-2xl border border-base-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between pb-3 border-b border-base-200">
                                                <div className="space-y-1.5">
                                                    <div className="skeleton h-5 w-36 rounded-md"></div>
                                                    <div className="skeleton h-3 w-44 rounded-md opacity-60"></div>
                                                </div>
                                                <div className="skeleton h-5 w-16 rounded-full"></div>
                                            </div>
                                            <div className="space-y-2.5 mt-3">
                                                {[1, 2, 3, 4].map((row) => (
                                                    <div key={row} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-base-200">
                                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                            <div className="skeleton w-9 h-9 rounded-lg shrink-0"></div>
                                                            <div className="space-y-1.5 flex-1 min-w-0">
                                                                <div className="skeleton h-3.5 w-32 max-w-full rounded-md"></div>
                                                                <div className="skeleton h-2.5 w-24 rounded-md opacity-60"></div>
                                                            </div>
                                                        </div>
                                                        <div className="space-y-1.5 flex flex-col items-end shrink-0">
                                                            <div className="skeleton h-5 w-20 rounded-full"></div>
                                                            <div className="skeleton h-2.5 w-14 rounded-md opacity-60"></div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="pt-3 mt-3 border-t border-base-200 flex justify-end">
                                            <div className="skeleton h-3.5 w-40 rounded-md"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Row 4: Store Summary Snapshot Bar (6 Tiles) */}
                            <div className="bg-base-100 rounded-2xl border border-base-200 p-4 shadow-2xs">
                                <div className="flex items-center justify-between mb-3 px-1">
                                    <div className="skeleton h-3 w-52 rounded-md opacity-60"></div>
                                    <div className="skeleton h-3 w-32 rounded-md opacity-50"></div>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                                    {[1, 2, 3, 4, 5, 6].map((tile) => (
                                        <div key={tile} className="p-2.5 bg-base-200/40 rounded-xl border border-base-200 flex flex-col items-center space-y-1.5">
                                            <div className="skeleton h-2.5 w-20 rounded-md opacity-60"></div>
                                            <div className="skeleton h-5 w-16 rounded-md"></div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                        </div>
                    </main>
                </div>

                {/* ── Sidebar Skeleton (Matches DashboardLayout 9 Nav Links + Footer) ── */}
                <div className="drawer-side z-40">
                    <label htmlFor="skeleton-drawer" aria-label="close sidebar" className="drawer-overlay"></label>
                    <ul className="menu bg-base-100 border-r border-base-300 min-h-full w-64 p-4 text-base gap-1">

                        {/* Sidebar Brand Skeleton */}
                        <div className="flex items-center gap-3 mb-6 px-2">
                            <div className="skeleton w-[42px] h-[42px] rounded-xl shrink-0"></div>
                            <div className="space-y-1.5">
                                <div className="skeleton h-3.5 w-24 rounded-md"></div>
                                <div className="skeleton h-2.5 w-16 rounded-md opacity-50"></div>
                            </div>
                            <div className="skeleton w-[18px] h-[18px] rounded ml-auto hidden lg:block opacity-40"></div>
                        </div>

                        {/* Menu Title */}
                        <li className="menu-title px-2 mb-1">
                            <div className="h-4 flex items-center">
                                <div className="skeleton h-3 w-20 rounded-md opacity-40"></div>
                            </div>
                        </li>

                        {/* 9 Nav Items Skeletons */}
                        {SIDEBAR_SKELETON_ITEMS.map((item, idx) => (
                            <li key={idx} className="pointer-events-none">
                                <div
                                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 h-10 ${
                                        item.active
                                            ? 'bg-blue-50/70 dark:bg-blue-950/40'
                                            : 'bg-base-200/30'
                                    }`}
                                >
                                    <div className="skeleton w-[18px] h-[18px] rounded-md shrink-0"></div>
                                    <div className={`skeleton h-3.5 ${item.width} rounded-md`}></div>
                                    {item.hasChevron && (
                                        <div className="skeleton w-4 h-4 rounded ml-auto shrink-0 opacity-50"></div>
                                    )}
                                </div>
                            </li>
                        ))}

                        {/* Bottom User Card Skeleton */}
                        <div className="mt-auto pt-3 border-t border-base-200">
                            <div className="flex items-center gap-3 px-2 py-2.5 rounded-xl">
                                <div className="skeleton w-[38px] h-[38px] rounded-full shrink-0"></div>
                                <div className="space-y-1.5 flex-1 min-w-0">
                                    <div className="skeleton h-3.5 w-24 rounded-md"></div>
                                    <div className="skeleton h-2.5 w-32 rounded-md opacity-50"></div>
                                </div>
                                <div className="skeleton h-4 w-4 rounded shrink-0 opacity-40"></div>
                            </div>
                        </div>

                    </ul>
                </div>

            </div>
        </div>
    );
};

export default Authenticating;
