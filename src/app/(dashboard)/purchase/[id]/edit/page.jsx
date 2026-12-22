"use client";
import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import axiosInstance from "@/app/lib/axiosInstance";
import Link from "next/link";
import { AlertCircle, ArrowLeft, RotateCcw, ArrowRightLeft } from "lucide-react";
import EditPurchaseForm from "@/Components/Purchase/EditPurchaseForm";

export default function FullEditPurchasePage() {
    const { id } = useParams();
    const router = useRouter();

    const { data: purchase, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["purchase-details", id],
        queryFn: async () => {
            const { data } = await axiosInstance.get(`/purchases/${id}`);
            return data;
        },
        enabled: Boolean(id),
        refetchOnWindowFocus: false
    });

    if (isLoading) {
        return (
            <div className="p-8 max-w-5xl mx-auto flex flex-col items-center justify-center min-h-[55vh] gap-3">
                <span className="loading loading-spinner loading-lg text-blue-600" />
                <p className="text-sm font-medium text-slate-500">Loading purchase record for full editing...</p>
            </div>
        );
    }

    if (isError || !purchase) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                    <AlertCircle size={32} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Purchase Record Not Found</h2>
                <p className="text-sm text-slate-500">
                    {error?.response?.data?.message ||
                        `We could not find a purchase record matching identifier: ${id}.`}
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/purchase")}
                        className="btn btn-sm btn-outline gap-2 rounded-xl cursor-pointer"
                    >
                        <ArrowLeft size={16} /> Back to Purchases
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none gap-2 rounded-xl cursor-pointer"
                    >
                        <RotateCcw size={16} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    if (purchase.isExchange === true || purchase.purchaseType === "exchange") {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                    <ArrowRightLeft size={30} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">This Record Is an Exchange</h2>
                <p className="text-sm text-slate-500">
                    Trade-in exchange records must be edited in the Exchange editor so linked sales and inventory stay in sync.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <Link href="/purchase" className="btn btn-sm btn-outline gap-2 rounded-xl">
                        <ArrowLeft size={16} /> Back to Purchases
                    </Link>
                    <Link
                        href={`/all-exchange/${purchase._id}/edit`}
                        className="btn btn-sm bg-blue-600 hover:bg-blue-700 text-white border-none gap-2 rounded-xl"
                    >
                        <ArrowRightLeft size={16} /> Open Exchange Editor
                    </Link>
                </div>
            </div>
        );
    }

    return <EditPurchaseForm key={purchase._id} initialPurchase={purchase} />;
}
