'use client';
import { useParams } from 'next/navigation';
import React from 'react';

const PurchaseDetails = () => {
    const { id } = useParams()
    return (
        <div>
            this is product details page
            id:{id}
        </div>
    );
};

export default PurchaseDetails;