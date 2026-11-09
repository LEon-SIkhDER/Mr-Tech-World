"use client";
import React from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';

const DeleteProduct = ({ children, className, id, productName = "this product", refetch }) => {
    const queryClient = useQueryClient();

    const handleDelete = async () => {
        if (!id) {
            toast.error("Invalid product ID");
            return;
        }

        const confirmResult = await Swal.fire({
            title: "Delete Product?",
            text: `Are you sure you want to remove ${productName !== "this product" ? `"${productName}"` : "this product"}? This action cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#64748b",
            reverseButtons: true,
        });

        if (!confirmResult.isConfirmed) return;

        const toastId = toast.loading("Deleting product...");
        try {
            const { data } = await axios.delete(`http://localhost:5000/product/${id}`);
            if (!data?.acknowledged && !data?.deletedCount) {
                throw new Error("Failed to delete product");
            }
            toast.success("Product deleted successfully", { id: toastId });
            queryClient.invalidateQueries({ queryKey: ["products"] });
            if (refetch) refetch();
        } catch (error) {
            toast.error(
                error?.response?.data?.message || error.message || "Failed to delete product",
                { id: toastId }
            );
        }
    };

    return (
        <button type="button" onClick={handleDelete} className={className}>
            {children}
        </button>
    );
};

export default DeleteProduct;
