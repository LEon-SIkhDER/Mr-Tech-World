"use client";
import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle, ArrowLeft, RotateCcw } from "lucide-react";
import ExchangeForm from "@/Components/Exchange/ExchangeForm";

export default function FullEditExchangePage() {
    const { id } = useParams();
    const router = useRouter();

    const { data: exchange, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["exchange-details", id],
        queryFn: async () => {
            try {
                const { data } = await axios.get(`http://localhost:5000/exchanges/${id}`);
                return data;
            } catch (err) {
                const status = err?.response?.status;
                const msg = err?.response?.data?.message;
                if (status === 404 && msg !== "Exchange record not found") {
                    const { data } = await axios.get(`http://localhost:5000/exchange/${id}`);
                    return data;
                }
                throw err;
            }
        },
        enabled: Boolean(id),
        refetchOnWindowFocus: false
    });

    if (isLoading) {
        return (
            <div className="p-8 max-w-5xl mx-auto flex flex-col items-center justify-center min-h-[55vh] gap-3">
                <span className="loading loading-spinner loading-lg text-indigo-600" />
                <p className="text-sm font-medium text-slate-500">Loading exchange record for full editing...</p>
            </div>
        );
    }

    if (isError || !exchange) {
        return (
            <div className="p-8 max-w-xl mx-auto text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                    <AlertCircle size={32} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Exchange Record Not Found</h2>
                <p className="text-sm text-slate-500">
                    {error?.response?.data?.message ||
                        `We could not find an exchange record matching identifier: ${id}.`}
                </p>
                <div className="flex justify-center gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => router.push("/all-exchange")}
                        className="btn btn-sm btn-outline gap-2 rounded-xl cursor-pointer"
                    >
                        <ArrowLeft size={16} /> Back to All Exchanges
                    </button>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="btn btn-sm bg-indigo-600 hover:bg-indigo-700 text-white border-none gap-2 rounded-xl cursor-pointer"
                    >
                        <RotateCcw size={16} /> Retry
                    </button>
                </div>
            </div>
        );
    }

    return <ExchangeForm key={exchange._id} mode="edit" initialExchange={exchange} />;
}
