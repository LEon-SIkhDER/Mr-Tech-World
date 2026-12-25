"use client";
import React from 'react';
import axiosInstance from '@/app/lib/axiosInstance';
import showSwal from '@/utils/showSwal';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';

const DeleteProduct = ({ children, className, id, productName = "this product", refetch }) => {
    const queryClient = useQueryClient();

    const handleDelete = async () => {
        if (!id) {
            toast.error("Invalid product ID");
            return;
        }

        const confirmResult = await showSwal({
            title: "Delete Product?",
            text: `Are you sure you want to remove ${productName !== "this product" ? `"${productName}"` : "this product"}? This action cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
            scrollbarPadding: false,
            heightAuto: false,
        });

        if (!confirmResult.isConfirmed) return;

        const toastId = toast.loading("Deleting product...");
        try {
            const { data } = await axiosInstance.delete(`/product/${id}`);
            if (!data?.acknowledged && !data?.deletedCount) {
                throw new Error("Failed to delete product");
            }
            toast.success("Product deleted successfully", { id: toastId });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            if (refetch) refetch();
        } catch (error) {
            // 1. Dismiss the loading toast
            toast.dismiss(toastId);
            // 2. If it's our API validation error (e.g. product has purchases or sales):
            if (error?.response?.status === 400) {
                showSwal({
                    title: "Cannot Delete Product",
                    html: `
                <div class="text-left text-sm space-y-2">
                    <p><strong>"${productName}"</strong> cannot be deleted because it is linked to transaction records:</p>
                    <div class="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-rose-700 text-xs">
                        ${error.response.data.message}
                    </div>
                    <p class="text-xs text-slate-500 pt-1">
                        To protect financial reports, tax invoices, and audit history, products with sales or purchase history cannot be deleted. You can mark it as inactive or archive it instead.
                    </p>
                </div>
            `,
                    icon: "warning",
                    confirmButtonText: "Understood",
                    confirmButtonColor: "#2563eb",
                    scrollbarPadding: false,
                    heightAuto: false,
                });
            } else {
                // 3. For any network error or 500 server error, show standard toast
                toast.error(
                    error?.response?.data?.message || error.message || "Failed to delete product"
                );
            }
        }
    };

    return (
        <button type="button" onClick={handleDelete} className={className}>
            {children}
        </button>
    );
};

export default DeleteProduct;
