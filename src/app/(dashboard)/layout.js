"use client";
import { AnimatePresence, motion } from "motion/react";
import NavLink from '@/Components/NavLink/NavLink';
import { Boxes, ChevronDown, ChevronUp, LayoutDashboard, List, ListPlus, LogOut, Moon, Package, PackagePlus, PanelLeftClose, Plus, PlusCircle, Repeat, RotateCcw, ScanBarcode, Settings, ShoppingCart, ShoppingCartPlus, Store, Timeline, TrendingUp, UserRound, Users, Wallet } from 'lucide-react';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import React, { useContext, useEffect, useMemo, useState, useRef } from 'react';
import showSwal from '@/utils/showSwal';
import toast from 'react-hot-toast';
import { authClient, useSession } from '../lib/auth-client';
import { canAccessRoute, filterNavLinksByRole, normalizeRole } from '../lib/rbac';
import userImage from "../../../public/user.png";
import Authenticating from '@/Components/Loading/Authenticating';
import DataContext from '@/Context/DataContext';
import ProfileModal from '@/Components/Modals/ProfileModal';
import SettingsModal from '@/Components/Modals/SettingsModal';
import { TooltipProvider } from '@/Components/InfoTooltip';

const NAV_LINKS = [
    { icon: LayoutDashboard, label: "Overview", to: "/" },
    { icon: ScanBarcode, label: "Point Of Sales", to: "/pos" },
    // { icon: ScanBarcode, label: "Point Of Sales2", to: "/pos2" },
    {
        icon: Timeline,
        label: "Categories",
        to: "/category"
    },
    {
        icon: Users,
        label: "Suppliers",
        subLinks: [
            { icon: Users, label: "All Suppliers", to: "/supplier" },
            { icon: Wallet, label: "Payment History", to: "/supplier/payments" }
        ]
    },
    {
        icon: Package,
        label: "Products",
        subLinks: [
            { icon: Boxes, label: "All Products", to: "/product" },
            { icon: PackagePlus, label: "Add Product", to: "/add-product" }
        ]
    },
    {
        icon: ShoppingCart,
        label: "Purchase",
        subLinks: [
            { icon: List, label: "All Purchase", to: "/purchase" },
            { icon: ShoppingCartPlus, label: "New Purchase", to: "/new-purchase" }
        ]
    },
    { icon: TrendingUp, label: "Sales Report", to: "/sales-report" },
    { icon: Store, label: "Retailers", to: "/retailer" },
    { icon: RotateCcw, label: "Return", to: "/return" },
    {
        icon: Repeat,
        label: "Exchange",
        subLinks: [
            { icon: List, label: "All Exchange", to: "/all-exchange" },
            { icon: Repeat, label: "New Exchange", to: "/new-exchange" }
        ]
    },
    { icon: UserRound, label: "Users", to: "/users" },

];

const DashboardLayout = ({ children }) => {
    const { theme, toggleTheme } = useContext(DataContext);
    // Dropdown state and ref
    const [dropdown, setDropdown] = useState(false);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdown(false);
            }
        };
        if (dropdown) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [dropdown]);

    const router = useRouter();
    const { data: user, isPending, error, refetch } = useSession();
    const hasRedirectedRef = useRef(false);
    const lastHeartbeatRef = useRef(0);

    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const pathname = usePathname();

    const userRole = normalizeRole(user?.user?.role);
    const isBlockedUser = Boolean(user?.user?.isBlock);
    const visibleNavLinks = useMemo(
        () => filterNavLinksByRole(NAV_LINKS, userRole),
        [userRole]
    );
    const isAuthorizedRoute = canAccessRoute(userRole, pathname);

    // Track open state for each dropdown menu independently
    const [openMenus, setOpenMenus] = useState({});

    const toggleMenu = (label) => {
        setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));
    };

    // Auto-expand whichever menu contains the current active route
    useEffect(() => {
        visibleNavLinks.forEach((link) => {
            if (link.subLinks) {
                const isMatch = link.subLinks.some(
                    (sub) => pathname === sub.to || (sub.to !== '/' && pathname.startsWith(sub.to))
                );
                if (isMatch) {
                    setOpenMenus((prev) => ({ ...prev, [link.label]: true }));
                }
            }
        });
    }, [pathname, visibleNavLinks]);

    useEffect(() => {
        if (!isPending && user && !isAuthorizedRoute) {
            router.replace('/');
        }
    }, [isPending, user, isAuthorizedRoute, router]);

    useEffect(() => {
        if (!isPending && isBlockedUser && !hasRedirectedRef.current) {
            hasRedirectedRef.current = true;
            authClient
                .signOut()
                .catch(() => {})
                .finally(() => {
                    router.replace('/sign-in?blocked=1');
                });
        }
    }, [isPending, isBlockedUser, router]);

    useEffect(() => {
        const userId = user?.user?.id;
        if (!userId || isBlockedUser) return undefined;

        const sendHeartbeat = async () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
                return;
            }
            const now = Date.now();
            if (now - lastHeartbeatRef.current < 30_000) return;
            lastHeartbeatRef.current = now;
            try {
                const res = await fetch('/api/users/heartbeat', {
                    method: 'POST',
                    keepalive: true,
                });
                if (res.status === 403 && !hasRedirectedRef.current) {
                    hasRedirectedRef.current = true;
                    authClient
                        .signOut()
                        .catch(() => {})
                        .finally(() => {
                            router.replace('/sign-in?blocked=1');
                        });
                } else if (res.status === 401) {
                    refetch?.();
                }
            } catch {
                // ignore transient network errors
            }
        };

        sendHeartbeat();
        const timer = setInterval(sendHeartbeat, 60_000);
        const onVisibility = () => {
            if (document.visibilityState === 'visible') {
                sendHeartbeat();
            }
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [user?.user?.id, isBlockedUser, router, refetch]);

    useEffect(() => {
        if (!isPending && !user && !error && !hasRedirectedRef.current) {
            hasRedirectedRef.current = true;
            authClient
                .signOut()
                .catch(() => {})
                .finally(() => {
                    router.replace('/sign-in?expired=1');
                });
        }
    }, [user, isPending, error, router]);

    if (!isPending && !user && error) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-[#0b1120]">
                <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Session Check Failed</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {error?.message || "Unable to verify your session. Please retry or sign in again."}
                    </p>
                    <div className="flex items-center justify-center gap-2.5 pt-1">
                        <button
                            type="button"
                            onClick={() => refetch?.()}
                            className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl cursor-pointer"
                        >
                            Retry
                        </button>
                        <button
                            type="button"
                            onClick={() => router.replace('/sign-in?expired=1')}
                            className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                        >
                            Go to Sign In
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (isPending || !user || isBlockedUser) {
        return <Authenticating></Authenticating>;
    }

    if (!isAuthorizedRoute) {
        return <Authenticating></Authenticating>;
    }
    // logout
    const logOut = async () => {
        const result = await showSwal({
            title: "Log out?",
            text: "Are you sure you want to end your session?",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Yes, log out",
            cancelButtonText: "Cancel",
            reverseButtons: true,
            scrollbarPadding: false, // <-- Prevents extra padding & jumping
            heightAuto: false,
        });

        if (result.isConfirmed) {
            setDropdown(false);
            // const toastId = toast.loading("Logging out...");
            try {
                await authClient.signOut({
                    fetchOptions: {
                        onSuccess: () => {
                            // toast.success("Logged out successfully", { id: toastId });
                            router.push('/sign-in');
                        }
                    }
                });
            } catch (err) {
                console.error("Logout error:", err);
                // toast.success("Logged out", { id: toastId });
                router.push('/sign-in');
            }
        }
    };
    return (
        <div className="drawer lg:drawer-open min-h-screen">
            <input id="my-drawer-3" type="checkbox" className="drawer-toggle" />

            {/* ── Main content ── */}
            <div className="drawer-content flex flex-col dark:bg-[#0b1120]">
                {/* Page content */}
                <main className="flex-1 space-y-8">
                    <TooltipProvider>{children}</TooltipProvider>
                </main>
            </div>

            {/* ── Sidebar ── */}
            <div className="drawer-side z-40">
                <label htmlFor="my-drawer-3" aria-label="close sidebar" className="drawer-overlay"></label>
                <ul className="menu bg-base-100 border-r border-base-300 h-dvh w-64 p-4 text-base gap-1 overflow-hidden flex-nowrap">

                    {/* Logo */}
                    <div className='flex items-center gap-3 mb-6 px-2 shrink-0'>
                        <Image
                            src="/logo.jpeg"
                            alt="Logo"
                            width={42}
                            height={42}
                            className='rounded-xl shadow-sm'
                        />
                        <div>
                            <h1 className="font-bold text-base-content leading-tight text-sm">Mr Tech World</h1>
                            <p className="text-xs text-base-content/40">Admin Panel</p>
                        </div>
                        <button
                            onClick={() => setIsSidebarOpen((prev) => !prev)}
                            className='ml-auto opacity-40 hover:opacity-100 duration-300 cursor-pointer lg:flex hidden'>
                            <PanelLeftClose size={18} />
                        </button>
                    </div>

                    <li className="menu-title text-xs uppercase tracking-widest text-base-content/30 px-2 mb-1">Navigation</li>

                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-0.5">
                    {visibleNavLinks.map((link, index) => {
                        const Icon = link.icon;

                        // Dropdown with sublinks (e.g. Categories, Products, Purchase)
                        if (link.subLinks) {
                            const isOpen = Boolean(openMenus[link.label]);
                            const isParentActive = link.subLinks.some(
                                (sub) => pathname === sub.to || (sub.to !== '/' && pathname.startsWith(sub.to))
                            );

                            return (
                                <li key={index}>
                                    {/* Parent Toggle Button */}
                                    <button
                                        type="button"
                                        onClick={() => toggleMenu(link.label)}
                                        className={`flex items-center justify-between w-full rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${isParentActive
                                            ? 'text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950/50 font-semibold'
                                            : 'text-base-content/70 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <Icon size={18} className="shrink-0" />
                                            <span>{link.label}</span>
                                        </div>
                                        <ChevronDown
                                            size={16}
                                            className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                                        />
                                    </button>

                                    {/* Submenu Links */}
                                    <AnimatePresence initial={false} >
                                        {isOpen && (
                                            <motion.ul
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: "auto", opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                transition={{ duration: 0.2, ease: "easeInOut" }}
                                                className="overflow-hidden ml-4 pl-2 border-l border-base-200 mt-1 space-y-1">
                                                {link.subLinks.map((sub, subIdx) => {
                                                    const SubIcon = sub.icon;
                                                    return (
                                                        <li key={subIdx}>
                                                            <NavLink
                                                                to={sub.to}
                                                                className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium text-base-content/60 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 transition-colors"
                                                            >
                                                                {SubIcon && <SubIcon size={14} className="shrink-0 opacity-70" />}
                                                                <span>{sub.label}</span>
                                                            </NavLink>
                                                        </li>
                                                    );
                                                })}
                                            </motion.ul>
                                        )}
                                    </AnimatePresence>

                                </li>
                            );
                        }

                        // Single Link (e.g. Overview, POS, Sales Report)
                        return (
                            <li key={index}>
                                <NavLink to={link.to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-base-content/70 hover:text-blue-600 hover:bg-blue-50 active:bg-blue-100 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 dark:active:bg-blue-900/50 transition-colors duration-150">
                                    <Icon size={18} className="shrink-0" />
                                    {link.label}
                                </NavLink>
                            </li>
                        );
                    })}
                    </div>

                    {/* Bottom Profile and Dropdown */}
                    <div ref={dropdownRef} className="mt-auto shrink-0 relative pt-3 border-t border-base-200">
                        <AnimatePresence>
                            {dropdown && (
                                <motion.div
                                    initial={{ opacity: 0, scaleY: 0 }}
                                    animate={{ opacity: 1, scaleY: 1 }}
                                    exit={{
                                        opacity: 0,
                                        scaleY: 0,
                                        transition: { duration: 0.15, ease: "easeIn" }
                                    }}
                                    transition={{
                                        scaleY: {
                                            type: "spring",
                                            damping: 20,
                                            stiffness: 280,
                                            mass: 0.8
                                        },
                                        opacity: { duration: 0.15 }
                                    }}
                                    style={{ originY: 1 }}
                                    className="!origin-bottom absolute bottom-full left-0 right-0 mb-2.5 bg-base-100 rounded-2xl border border-base-200 shadow-xl shadow-slate-900/10 dark:shadow-black/50 p-1.5 z-50 overflow-hidden"
                                >
                                    {/* User Info Header */}
                                    <div className="px-3 py-2 border-b border-base-200 mb-1">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/40">Signed in as</p>
                                        <p className="text-xs font-semibold text-base-content truncate mt-0.5">{user?.user?.name || "Admin"}</p>
                                        <p className="text-[11px] text-base-content/50 truncate">{user?.user?.email}</p>
                                    </div>

                                    <ul className="space-y-0.5">
                                        <li>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDropdown(false);
                                                    setIsProfileModalOpen(true);
                                                }}
                                                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-medium text-base-content/70 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 rounded-xl transition-colors cursor-pointer text-left"
                                            >
                                                <UserRound size={15} className="shrink-0 opacity-70" />
                                                <span>Profile</span>
                                            </button>
                                        </li>
                                        {/* Settings */}
                                        <li>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDropdown(false);
                                                    setIsSettingsModalOpen(true);
                                                }}
                                                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-medium text-base-content/70 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 rounded-xl transition-colors cursor-pointer text-left"
                                            >
                                                <Settings size={15} className="shrink-0 opacity-70" />
                                                <span>Settings</span>
                                            </button>
                                        </li>

                                        {/* Dark Theme */}
                                        <li>
                                            <label className="flex items-center justify-between w-full px-3 py-2 text-xs font-medium text-base-content/70 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40 rounded-xl transition-colors cursor-pointer">
                                                <div className="flex items-center gap-2.5">
                                                    <Moon size={15} className="shrink-0 opacity-70" />
                                                    <span>Dark Theme</span>
                                                </div>
                                                <input
                                                    type="checkbox"
                                                    checked={theme === "dark"}
                                                    onChange={toggleTheme}
                                                    className="toggle toggle-xs toggle-primary"
                                                />
                                            </label>
                                        </li>

                                        {/* Divider */}
                                        {/* <li className="my-1 border-t border-base-200" /> */}

                                        {/* Log Out */}
                                        <li>
                                            <button
                                                type="button"
                                                onClick={logOut}
                                                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer text-left"
                                            >
                                                <LogOut size={15} className="shrink-0 text-rose-500" />
                                                <span>Log Out</span>
                                            </button>
                                        </li>
                                    </ul>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Profile Bar Trigger */}
                        <div
                            onClick={() => setDropdown((prev) => !prev)}
                            className={`flex items-center gap-3 px-2 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer ${dropdown ? "bg-base-200 shadow-xs" : "hover:bg-base-200"
                                }`}
                        >
                            <div className="relative shrink-0">
                                <Image
                                    src={user?.user?.image || userImage}
                                    alt={user?.user?.name || "user"}
                                    width={38}
                                    height={38}
                                    referrerPolicy="no-referrer"
                                    unoptimized
                                    className="rounded-full object-cover ring-2 ring-base-300"
                                />
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-success rounded-full ring-2 ring-base-100"></span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-base-content truncate">{user?.user?.name}</p>
                                <p className="text-xs text-base-content/40 truncate">{user?.user?.email}</p>
                            </div>
                            <ChevronUp
                                size={16}
                                className={`text-base-content/40 transition-transform duration-200 shrink-0 ${dropdown ? "rotate-180 text-blue-600" : ""
                                    }`}
                            />
                        </div>
                    </div>

                </ul>
            </div>

            <ProfileModal
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
            />
            <SettingsModal
                isOpen={isSettingsModalOpen}
                onClose={() => setIsSettingsModalOpen(false)}
            />
        </div>
    );
};

export default DashboardLayout;
