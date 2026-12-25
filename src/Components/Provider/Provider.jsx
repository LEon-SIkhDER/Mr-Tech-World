"use client"
import DataProvider from '@/Context/DataProvider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { Toaster } from 'react-hot-toast';
const queryClient = new QueryClient();

const Provider = ({ children }) => {
    return (
        <>
            <Toaster
                toastOptions={{
                    className:
                        "!bg-white !text-slate-900 !border !border-slate-200 dark:!bg-slate-800 dark:!text-slate-100 dark:!border-slate-700 !shadow-lg",
                }}
            />
            <QueryClientProvider client={queryClient}>
                <DataProvider>
                    {children}
                </DataProvider>
            </QueryClientProvider>
        </>
    );
};

export default Provider;