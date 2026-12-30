"use client";
import React from "react";
import { AlertTriangle, CheckCircle2, PackageCheck, ShieldAlert, Truck } from "lucide-react";

const STATUS_CONFIG = {
    pending_supplier_return: {
        label: "Damaged • Pending Send",
        cls: "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
        Icon: Truck,
    },
    sent_to_supplier: {
        label: "Sent to Supplier",
        cls: "bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
        Icon: Truck,
    },
    damaged_loss: {
        label: "Damaged • Non-Returnable",
        cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
        Icon: ShieldAlert,
    },
    settled_with_supplier: {
        label: "Settled with Supplier",
        cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
        Icon: CheckCircle2,
    },
    restocked: {
        label: "Restocked to Inventory",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
        Icon: PackageCheck,
    },
};

export default function ReturnStatusBadge({ status, resolutionType, count, className = "" }) {
    const normalized = String(status || "").trim().toLowerCase();
    const base = STATUS_CONFIG[normalized] || {
        label: status || "Returned",
        cls: "bg-slate-100 text-slate-700 border-slate-200",
        Icon: AlertTriangle,
    };

    let displayLabel = base.label;
    if (normalized === "settled_with_supplier") {
        if (resolutionType === "replace") {
            displayLabel = "Replaced by Supplier";
        } else if (resolutionType === "refund") {
            displayLabel = "Refunded by Supplier";
        }
    } else if (normalized === "damaged_loss" && resolutionType === "refused") {
        displayLabel = "Supplier Refused • Loss";
    }

    if (typeof count === "number" && count > 0) {
        displayLabel = `${count} ${displayLabel}`;
    }

    const Icon = base.Icon;

    return (
        <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${base.cls} ${className}`}
        >
            <Icon size={12} aria-hidden="true" className="shrink-0" />
            <span>{displayLabel}</span>
        </span>
    );
}
