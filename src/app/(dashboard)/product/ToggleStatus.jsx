"use client";
import React from 'react';
import axiosInstance from '@/app/lib/axiosInstance';
import showSwal from '@/utils/showSwal';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';

const ToggleStatus = ({
    children,
    className,
    productId,
    id,
    currentStatus,
    newStatus,
    productName = "this product",
    refetch,
    showConfirm = true
}) => {
    const queryClient = useQueryClient();

    const handleToggleStatus = async (e) => {
        if (e) e.stopPropagation();

        const targetId = productId || id;
        if (!targetId) {
            toast.error("Invalid product ID");
            return;
        }

        // Determine target status
        const resolvedCurrent = currentStatus?.toLowerCase();
        const targetStatus = newStatus || (resolvedCurrent === "inactive" ? "active" : "inactive");
        const actionVerb = targetStatus === "active" ? "activate" : "deactivate";

        if (showConfirm) {
            const confirmResult = await showSwal({
                title: `${targetStatus === "active" ? "Activate" : "Deactivate"} Product?`,
                text: `Are you sure you want to ${actionVerb} ${productName !== "this product" ? `"${productName}"` : "this product"}?`,
                icon: targetStatus === "active" ? "question" : "warning",
                showCancelButton: true,
                confirmButtonText: `Yes, ${actionVerb}`,
                cancelButtonText: "Cancel",
                confirmButtonColor: targetStatus === "active" ? "#10b981" : "#d97706",
                cancelButtonColor: "#64748b",
                reverseButtons: true,
                scrollbarPadding: false,
                heightAuto: false,
            });

            if (!confirmResult.isConfirmed) return;
        }

        const toastId = toast.loading(`${targetStatus === "active" ? "Activating" : "Deactivating"} product...`);

        try {
            const { data } = await axiosInstance.patch(`/product/${targetId}/status`, {
                status: targetStatus
            });

            if (data?.success || data?.modifiedCount !== undefined) {
                toast.success(
                    `Product ${targetStatus === "active" ? "activated" : "deactivated"} successfully`,
                    { id: toastId }
                );
                queryClient.invalidateQueries({ queryKey: ["products"] });
                queryClient.invalidateQueries({ queryKey: ["exchanges-list"] });
                queryClient.invalidateQueries({ queryKey: ["exchange-details"] });
                if (refetch) refetch();
            } else {
                throw new Error(data?.message || "Failed to update product status");
            }
        } catch (error) {
            toast.error(
                error?.response?.data?.message || error.message || "Failed to update product status",
                { id: toastId }
            );
        }
    };

    return (
        <button
            type="button"
            onClick={handleToggleStatus}
            className={className}
        >
            {children}
        </button>
    );
};

export default ToggleStatus;
