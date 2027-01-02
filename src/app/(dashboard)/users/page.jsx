"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/lib/axiosInstance';
import { useSession } from '@/app/lib/auth-client';
import { format } from 'date-fns';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
    AlertCircle,
    BadgeCheck,
    Ban,
    CheckCircle2,
    Clock,
    Globe,
    KeyRound,
    Link2,
    Mail,
    Plus,
    RotateCcw,
    Search,
    ShieldCheck,
    UserCheck,
    UserCog,
    Users,
    X,
} from 'lucide-react';
import ActionDropdown from '@/Components/ActionDropdown';
import InfoTooltip from '@/Components/InfoTooltip';
import GenerateSignUpUrlModal from './GenerateSignUpUrlModal';
import SignUpTokensModal from './SignUpTokensModal';

const ROLE_STYLES = {
    admin: {
        label: 'Admin',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        Icon: ShieldCheck,
    },
    staff: {
        label: 'Staff',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        Icon: UserCog,
    },
    blocked: {
        label: 'Blocked',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        Icon: Ban,
    },
};

const formatDateSafe = (value, pattern = 'dd MMM yyyy') => {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '—';
    return format(parsed, pattern);
};

const getInitials = (name, email) => {
    const source = (name || email || 'U').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
};

const ACTIVE_WINDOW_MS = 2 * 60 * 1000;

const getActiveStatus = (user, nowMs) => {
    if (!user?.lastActiveAt) {
        return { isOnline: false, label: '—', exact: '' };
    }
    const parsed = new Date(user.lastActiveAt);
    const activeMs = parsed.getTime();
    if (Number.isNaN(activeMs)) {
        return { isOnline: false, label: '—', exact: '' };
    }

    const exact = format(parsed, 'dd MMM yyyy, hh:mm a');
    const diffMs = Math.max(0, nowMs - activeMs);
    const isOnline = Boolean(user.hasActiveSession && !user.isBlock && diffMs <= ACTIVE_WINDOW_MS);

    if (isOnline) {
        return { isOnline: true, label: 'Active', exact };
    }

    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) {
        return { isOnline: false, label: 'Just now', exact };
    }
    if (mins < 60) {
        return { isOnline: false, label: `${mins}m ago`, exact };
    }
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) {
        return { isOnline: false, label: `${hrs}h ago`, exact };
    }
    const days = Math.floor(hrs / 24);
    if (days < 7) {
        return { isOnline: false, label: `${days}d ago`, exact };
    }
    return { isOnline: false, label: exact, exact };
};

const UsersPage = () => {
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const currentUserId = String(session?.user?.id || '').trim();
    const currentUserEmail = String(session?.user?.email || '').trim().toLowerCase();
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
    const [isTokensModalOpen, setIsTokensModalOpen] = useState(false);
    const [updatingUserId, setUpdatingUserId] = useState(null);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const debounceTimer = useRef(null);

    const handleSearchChange = (e) => {
        const value = e.target.value;
        setSearchInput(value);
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(value);
        }, 350);
    };

    const clearFilters = () => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        setSearchInput('');
        setDebouncedSearch('');
        setRoleFilter('all');
    };

    useEffect(() => {
        const ticker = setInterval(() => setNowMs(Date.now()), 30_000);
        return () => {
            clearInterval(ticker);
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, []);

    const {
        data: users = [],
        isLoading,
        isError,
        error,
        refetch,
    } = useQuery({
        queryKey: ['users', debouncedSearch, roleFilter],
        queryFn: async () => {
            const params = new URLSearchParams();
            if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
            if (roleFilter && roleFilter !== 'all') params.set('role', roleFilter);
            const qs = params.toString();
            const { data } = await axiosInstance.get(qs ? `/users?${qs}` : '/users');
            return Array.isArray(data) ? data : [];
        },
        refetchInterval: 30_000,
    });

    const { data: tokens = [], refetch: refetchTokens } = useQuery({
        queryKey: ['signup-tokens'],
        queryFn: async () => {
            const { data } = await axiosInstance.get('/token/get');
            return Array.isArray(data) ? data : [];
        },
    });

    const handleTokenDeleted = (deletedKey) => {
        queryClient.setQueryData(['signup-tokens'], (prev) =>
            Array.isArray(prev)
                ? prev.filter((t) => (t._id || t.token) !== deletedKey)
                : []
        );
    };

    const isCurrentUser = (targetUser) => {
        if (!targetUser) return false;
        const matchesId = Boolean(currentUserId) && String(targetUser._id || '') === currentUserId;
        const matchesEmail = Boolean(currentUserEmail) && String(targetUser.email || '').trim().toLowerCase() === currentUserEmail;
        return matchesId || matchesEmail;
    };

    const handleUpdateRole = async (targetUser, nextRole) => {
        if (!targetUser?._id || updatingUserId) return;

        if (isCurrentUser(targetUser)) {
            toast.error("You cannot demote or change your own role");
            return;
        }

        const label = nextRole === 'admin' ? 'Admin' : 'Staff';
        const toastId = toast.loading(
            nextRole === 'admin' ? 'Approving as Admin...' : 'Demoting to Staff...'
        );
        setUpdatingUserId(targetUser._id);

        try {
            await axiosInstance.patch(
                `/users/${encodeURIComponent(targetUser._id)}/role`,
                {
                    role: nextRole,
                    requesterEmail: session?.user?.email || '',
                }
            );
            await queryClient.invalidateQueries({ queryKey: ['users'] });
            toast.success(`${targetUser.name || targetUser.email} is now ${label}`, { id: toastId });
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || "Failed to update user role",
                { id: toastId }
            );
        } finally {
            setUpdatingUserId(null);
        }
    };

    const handleToggleBlock = async (targetUser, nextBlock) => {
        if (!targetUser?._id || updatingUserId) return;

        if (isCurrentUser(targetUser)) {
            toast.error("You cannot block your own account");
            return;
        }

        const toastId = toast.loading(
            nextBlock ? 'Blocking user...' : 'Unblocking user...'
        );
        setUpdatingUserId(targetUser._id);

        try {
            await axiosInstance.patch(
                `/users/${encodeURIComponent(targetUser._id)}/block`,
                {
                    isBlock: nextBlock,
                    requesterEmail: session?.user?.email || '',
                }
            );
            if (nextBlock) {
                await fetch('/api/users/revoke-sessions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: String(targetUser._id || targetUser.id || ''),
                    }),
                }).catch(() => {});
            }
            await queryClient.invalidateQueries({ queryKey: ['users'] });
            toast.success(
                `${targetUser.name || targetUser.email} has been ${nextBlock ? 'blocked' : 'unblocked'}`,
                { id: toastId }
            );
        } catch (err) {
            toast.error(
                err?.response?.data?.message || err?.message || "Failed to update block status",
                { id: toastId }
            );
        } finally {
            setUpdatingUserId(null);
        }
    };

    const summary = useMemo(() => {
        const total = users.length;
        let admins = 0;
        let staff = 0;
        let verified = 0;

        for (const u of users) {
            const roleKey = String(u.role || 'staff').toLowerCase();
            if (roleKey === 'admin') {
                admins += 1;
            } else if (roleKey === 'staff') {
                staff += 1;
            }
            if (u.emailVerified) {
                verified += 1;
            }
        }

        return { total, admins, staff, verified };
    }, [users]);

    const hasActiveFilters = Boolean(debouncedSearch.trim()) || roleFilter !== 'all';

    return (
        <div className="space-y-6 p-4">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-base-200">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-base-content tracking-tight">
                        Users
                    </h1>
                    <h2 className="text-sm font-normal text-base-content/60 mt-1">
                        Manage team accounts, roles, linked sign-in methods, and account status
                    </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {tokens.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setIsTokensModalOpen(true)}
                            className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150"
                        >
                            <Link2 size={15} className="text-blue-600" aria-hidden="true" />
                            <span>Tokens</span>
                            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold bg-blue-600 text-white tabular-nums">
                                {tokens.length}
                            </span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setIsGenerateModalOpen(true)}
                        className="btn btn-sm sm:btn-md h-10 min-h-[40px] px-4 bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm shadow-blue-200 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-all duration-150 active:scale-95 hover:shadow-md hover:shadow-blue-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                        <Plus size={16} className="stroke-[2.5]" aria-hidden="true" />
                        <span>Generate Sign Up URL</span>
                    </button>
                </div>
            </div>

            {/* Quick Summary Metrics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {hasActiveFilters ? 'Matching Users' : 'Total Users'}
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                            {summary.total}
                        </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Users size={18} aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Admins
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                            {summary.admins}
                        </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                        <ShieldCheck size={18} aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Staff
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                            {summary.staff}
                        </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                        <UserCheck size={18} aria-hidden="true" />
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Verified Emails
                        </p>
                        <p className="text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                            {summary.verified}
                        </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                        <BadgeCheck size={18} aria-hidden="true" />
                    </div>
                </div>
            </div>

            {/* Users Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Table Toolbar */}
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                        <div className="relative w-full sm:w-72 md:w-80">
                            <input
                                type="text"
                                aria-label="Search users"
                                value={searchInput}
                                onChange={handleSearchChange}
                                placeholder="Search users by name, email, or role..."
                                className="input input-sm h-9 w-full pl-9 pr-8 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
                            />
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                aria-hidden="true"
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => {
                                        if (debounceTimer.current) clearTimeout(debounceTimer.current);
                                        setSearchInput('');
                                        setDebouncedSearch('');
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                    <X size={14} aria-hidden="true" />
                                </button>
                            )}
                        </div>

                        <select
                            aria-label="Filter users by role"
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value)}
                            className="select select-sm h-9 w-full sm:w-36 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 focus:bg-white focus:border-blue-500 focus:outline-none transition-all"
                        >
                            <option value="all">All Roles</option>
                            <option value="admin">Admin</option>
                            <option value="staff">Staff</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        <span>
                            Showing <span className="font-bold text-slate-800 tabular-nums">{users.length}</span>{' '}
                            {users.length === 1 ? 'user' : 'users'}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="table table-sm md:table-md w-full">
                        <thead>
                            <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider">
                                <th className="w-12 text-center">S/N</th>
                                <th>User</th>
                                <th>Email &amp; Verification</th>
                                <th>Role</th>
                                <th>Method</th>
                                <th>Active</th>
                                <th>Joined</th>
                                <th className="text-center w-20">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                [1, 2, 3, 4].map((row) => (
                                    <tr key={row} className="border-b border-slate-200/80">
                                        <td className="text-center">
                                            <div className="skeleton h-3.5 w-5 mx-auto rounded" />
                                        </td>
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <div className="skeleton w-9 h-9 rounded-full shrink-0" />
                                                <div className="space-y-1.5">
                                                    <div className="skeleton h-3.5 w-28 rounded" />
                                                    <div className="skeleton h-2.5 w-16 rounded opacity-60" />
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="space-y-1.5">
                                                <div className="skeleton h-3.5 w-40 rounded" />
                                                <div className="skeleton h-4 w-20 rounded-full" />
                                            </div>
                                        </td>
                                        <td>
                                            <div className="skeleton h-5 w-16 rounded-full" />
                                        </td>
                                        <td>
                                            <div className="skeleton h-5 w-16 rounded-md" />
                                        </td>
                                        <td>
                                            <div className="skeleton h-3.5 w-28 rounded" />
                                        </td>
                                        <td>
                                            <div className="skeleton h-3.5 w-20 rounded" />
                                        </td>
                                        <td className="text-center">
                                            <div className="skeleton h-6 w-6 rounded-full mx-auto" />
                                        </td>
                                    </tr>
                                ))
                            ) : isError ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-14 px-4">
                                        <div className="flex flex-col items-center justify-center gap-2.5">
                                            <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                                                <AlertCircle size={22} aria-hidden="true" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-slate-800">
                                                    Failed to load users
                                                </p>
                                                <p className="text-xs text-slate-500 mt-0.5 max-w-md">
                                                    {error?.response?.data?.message ||
                                                        error?.message ||
                                                        'Unable to reach the server. Please try again.'}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => refetch()}
                                                className="btn btn-xs h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white border-none rounded-lg font-semibold gap-1.5 mt-1 cursor-pointer"
                                            >
                                                <RotateCcw size={13} aria-hidden="true" />
                                                <span>Retry</span>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : users.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="text-center py-16 px-4 text-sm text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <Users size={24} aria-hidden="true" />
                                            </div>
                                            <div>
                                                <p className="font-semibold text-slate-700">No users found</p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {hasActiveFilters
                                                        ? 'No users matched your current search or role filter.'
                                                        : 'Registered team accounts will appear here once created.'}
                                                </p>
                                                {hasActiveFilters && (
                                                    <button
                                                        type="button"
                                                        onClick={clearFilters}
                                                        className="btn btn-xs h-7 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg mt-2.5 cursor-pointer"
                                                    >
                                                        Clear filters
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                users.map((user, index) => {
                                    const roleRaw = String(user.role || 'staff').toLowerCase();
                                    const roleConfig = ROLE_STYLES[roleRaw] || ROLE_STYLES.staff;
                                    const RoleIcon = roleConfig.Icon;
                                    const lastSignInRaw = String(user.lastLoginMethod || user.providers?.[0] || '').trim().toLowerCase();
                                    const isBlocked = Boolean(user.isBlock);
                                    const isSelf = isCurrentUser(user);
                                    const isUpdatingRow = updatingUserId === user._id;

                                    return (
                                        <tr
                                            key={user._id || user.email || index}
                                            className={`border-b border-slate-200/80 transition-all ${
                                                isUpdatingRow
                                                    ? 'opacity-60 pointer-events-none'
                                                    : 'hover:bg-slate-50/70'
                                            }`}
                                        >
                                            <th className="w-12 text-center font-normal text-slate-500 tabular-nums">
                                                {index + 1}
                                            </th>

                                            {/* User Identity */}
                                            <td className="min-w-[200px]">
                                                <div className="flex items-center gap-3">
                                                    {user.image ? (
                                                        <Image
                                                            src={user.image}
                                                            alt={user.name || 'User avatar'}
                                                            width={38}
                                                            height={38}
                                                            referrerPolicy="no-referrer"
                                                            unoptimized
                                                            className="w-9 h-9 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
                                                        />
                                                    ) : (
                                                        <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 shrink-0 font-bold text-xs">
                                                            {getInitials(user.name, user.email)}
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-900 leading-tight truncate">
                                                            {user.name || 'Unnamed User'}
                                                        </div>
                                                        <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                                                            {user._id ? `ID: ${String(user._id).slice(-6)}` : '—'}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Email & Verification */}
                                            <td className="min-w-[210px]">
                                                <div className="space-y-1">
                                                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                                                        <Mail size={13} className="text-slate-400 shrink-0" aria-hidden="true" />
                                                        <span className="truncate max-w-[220px]" title={user.email}>
                                                            {user.email || '—'}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        {user.emailVerified ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                <CheckCircle2 size={11} aria-hidden="true" />
                                                                <span>Verified</span>
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                                <Clock size={11} aria-hidden="true" />
                                                                <span>Unverified</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Role */}
                                            <td>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${roleConfig.badgeClass}`}
                                                    >
                                                        <RoleIcon size={13} aria-hidden="true" />
                                                        <span>{roleConfig.label}</span>
                                                    </span>
                                                    {isBlocked && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap bg-rose-50 text-rose-700 border-rose-200">
                                                            <Ban size={11} aria-hidden="true" />
                                                            <span>Blocked</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Last Sign-In Method */}
                                            <td>
                                                {lastSignInRaw ? (() => {
                                                    const isGoogle = lastSignInRaw === 'google';
                                                    const isEmail = lastSignInRaw === 'email' || lastSignInRaw === 'credential';
                                                    const label = isGoogle
                                                        ? 'Google'
                                                        : isEmail
                                                        ? 'Email'
                                                        : `${lastSignInRaw.charAt(0).toUpperCase()}${lastSignInRaw.slice(1)}`;
                                                    return (
                                                        <span
                                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                                                                isGoogle
                                                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                                            }`}
                                                        >
                                                            {isGoogle ? (
                                                                <Globe size={11} aria-hidden="true" />
                                                            ) : (
                                                                <KeyRound size={11} aria-hidden="true" />
                                                            )}
                                                            <span>{label}</span>
                                                        </span>
                                                    );
                                                })() : (
                                                    <span className="text-xs text-slate-400">—</span>
                                                )}
                                            </td>

                                            {/* Active */}
                                            <td className="text-xs text-slate-500 font-medium whitespace-nowrap tabular-nums">
                                                {(() => {
                                                    const status = getActiveStatus(user, nowMs);
                                                    if (status.isOnline) {
                                                        return (
                                                            <InfoTooltip text={`Active now • ${status.exact}`}>
                                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                                                                    <span>Active</span>
                                                                </span>
                                                            </InfoTooltip>
                                                        );
                                                    }
                                                    if (status.exact) {
                                                        return (
                                                            <InfoTooltip text={`Last active: ${status.exact}`}>
                                                                <span>{status.label}</span>
                                                            </InfoTooltip>
                                                        );
                                                    }
                                                    return <span>—</span>;
                                                })()}
                                            </td>

                                            {/* Joined */}
                                            <td className="text-xs text-slate-500 font-medium whitespace-nowrap tabular-nums">
                                                {formatDateSafe(user.createdAt)}
                                            </td>

                                            {/* Actions */}
                                            <th className="text-center w-20">
                                                {isSelf ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                                        You
                                                    </span>
                                                ) : (
                                                    <ActionDropdown>
                                                        {roleRaw === 'admin' ? (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(updatingUserId)}
                                                                    onClick={() => handleUpdateRole(user, 'staff')}
                                                                    className="flex items-center gap-2 py-2 text-amber-700 hover:bg-amber-50 rounded-lg w-full text-left cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                                                >
                                                                    <UserCog size={15} aria-hidden="true" />
                                                                    <span>Demote as Staff</span>
                                                                </button>
                                                            </li>
                                                        ) : (
                                                            <li>
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(updatingUserId)}
                                                                    onClick={() => handleUpdateRole(user, 'admin')}
                                                                    className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg w-full text-left cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                                                >
                                                                    <ShieldCheck size={15} aria-hidden="true" />
                                                                    <span>Approve as Admin</span>
                                                                </button>
                                                            </li>
                                                        )}
                                                        <li className="mt-0.5 pt-0.5 border-t border-slate-200">
                                                            {isBlocked ? (
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(updatingUserId)}
                                                                    onClick={() => handleToggleBlock(user, false)}
                                                                    className="flex items-center gap-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg w-full text-left cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                                                >
                                                                    <CheckCircle2 size={15} aria-hidden="true" />
                                                                    <span>Unblock</span>
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(updatingUserId)}
                                                                    onClick={() => handleToggleBlock(user, true)}
                                                                    className="flex items-center gap-2 py-2 text-rose-600 hover:bg-rose-50 rounded-lg w-full text-left cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                                                                >
                                                                    <Ban size={15} aria-hidden="true" />
                                                                    <span>Block</span>
                                                                </button>
                                                            )}
                                                        </li>
                                                    </ActionDropdown>
                                                )}
                                            </th>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <GenerateSignUpUrlModal
                isOpen={isGenerateModalOpen}
                onClose={() => setIsGenerateModalOpen(false)}
                onTokenGenerated={refetchTokens}
            />
            <SignUpTokensModal
                isOpen={isTokensModalOpen}
                onClose={() => setIsTokensModalOpen(false)}
                tokens={tokens}
                onTokenDeleted={handleTokenDeleted}
            />
        </div>
    );
};

export default UsersPage;
