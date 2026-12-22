'use client'
import React from 'react';
import {
    AlertCircle,
    BangladeshiTaka,
    Clock,
    Package,
    PauseCircle,
    Phone,
    RotateCcw,
    Trash2,
    User,
    X
} from 'lucide-react';

const formatHeldTime = (isoString) => {
    if (!isoString) return '—';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-US', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
};

const HeldOrdersModal = ({
    isOpen,
    onClose,
    heldOrders = [],
    onRemove,
    onResume,
    resumingOrderId = null,
    resumeError = null
}) => {
    if (!isOpen) return null;

    return (
        <dialog className="modal modal-open z-50">
            <div className="modal-box bg-white border border-slate-200 shadow-2xl max-w-2xl w-full p-0 rounded-2xl overflow-hidden flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 bg-slate-50/80 border-b border-slate-200 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                            <PauseCircle size={20} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-900">Held Orders</h3>
                                <span
                                    className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold ${
                                        heldOrders.length > 0
                                            ? 'bg-amber-500 text-white'
                                            : 'bg-slate-200 text-slate-600'
                                    }`}
                                >
                                    {heldOrders.length}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Paused sales stored locally on this device
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close held orders modal"
                        className="btn btn-sm btn-circle btn-ghost text-slate-400 hover:text-slate-700"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto flex-1 space-y-3 bg-slate-50/40">
                    {heldOrders.length === 0 ? (
                        <div className="flex flex-col items-center justify-center text-center py-12 px-4">
                            <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
                                <PauseCircle size={28} />
                            </div>
                            <p className="text-sm font-bold text-slate-700">No held orders</p>
                            <p className="text-xs text-slate-400 mt-1 max-w-xs">
                                When you click &ldquo;Hold&rdquo; on a sale, it will appear here so you can come back to it later.
                            </p>
                        </div>
                    ) : (
                        heldOrders.map((order) => {
                            const items = Array.isArray(order.cart) ? order.cart : [];
                            const totalItems =
                                order.totalCartItems ??
                                items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
                            const isResumingThis = resumingOrderId === order.id;
                            const orderErrors =
                                resumeError?.orderId === order.id && Array.isArray(resumeError.messages)
                                    ? resumeError.messages
                                    : [];

                            return (
                                <div
                                    key={order.id}
                                    className="bg-white rounded-xl border border-slate-200 hover:border-blue-200 transition-colors p-4 space-y-3 shadow-2xs"
                                >
                                    {/* Top Row: ID, Timestamp, Price Type & Total */}
                                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-mono font-bold text-slate-800">
                                                    {order.id}
                                                </span>
                                                <span
                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                                        order.priceType === 'mrp'
                                                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                            : 'bg-blue-50 text-blue-700 border-blue-200'
                                                    }`}
                                                >
                                                    {order.priceType === 'mrp' ? 'MRP' : 'Retail'}
                                                </span>
                                                {order.paymentMethod && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                                        {order.paymentMethod}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                                <span className="inline-flex items-center gap-1">
                                                    <User size={12} className="text-slate-400" />
                                                    <strong className="font-semibold text-slate-700">
                                                        {order.customerName || 'Walk-In Customer'}
                                                    </strong>
                                                </span>
                                                {order.customerPhone && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Phone size={12} className="text-slate-400" />
                                                        {order.customerPhone}
                                                    </span>
                                                )}
                                                <span className="inline-flex items-center gap-1 text-slate-400">
                                                    <Clock size={12} />
                                                    {formatHeldTime(order.heldAt)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <div className="text-base font-black text-slate-900 inline-flex items-center">
                                                <BangladeshiTaka size={16} className="shrink-0" />
                                                <span>{Number(order.totalPayable || 0).toLocaleString()}</span>
                                            </div>
                                            <p className="text-[11px] text-slate-500">
                                                {totalItems} {totalItems === 1 ? 'item' : 'items'}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Items Preview */}
                                    <div className="space-y-1">
                                        {items.map((item, idx) => (
                                            <div
                                                key={item.itemKey || idx}
                                                className="flex items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5"
                                            >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <Package size={12} className="text-slate-400 shrink-0" />
                                                    <span className="font-medium text-slate-800 truncate">
                                                        {item.name}
                                                        {item.variantTitle ? ` (${item.variantTitle})` : ''}
                                                    </span>
                                                    <span className="text-slate-400 shrink-0">
                                                        × {item.quantity}
                                                    </span>
                                                </div>
                                                <span className="font-semibold text-slate-700 inline-flex items-center shrink-0">
                                                    <BangladeshiTaka size={11} className="shrink-0" />
                                                    {Number(item.total || 0).toLocaleString()}
                                                </span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Inline Stock Validation Error Box */}
                                    {orderErrors.length > 0 && (
                                        <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-700 space-y-1">
                                            <div className="flex items-center gap-1.5 font-bold text-rose-800">
                                                <AlertCircle size={14} className="shrink-0" />
                                                <span>Cannot resume &mdash; stock issue</span>
                                            </div>
                                            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                                                {orderErrors.map((msg, errIdx) => (
                                                    <li key={errIdx}>{msg}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {/* Optional Adjustments + Actions */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                            {Number(order.discountAmount) > 0 && (
                                                <span className="text-emerald-600 font-medium inline-flex items-center">
                                                    Discount: -<BangladeshiTaka size={11} className="shrink-0" />
                                                    {Number(order.discountAmount).toLocaleString()}
                                                </span>
                                            )}
                                            {Number(order.deliveryFee) > 0 && (
                                                <span className="text-blue-600 font-medium inline-flex items-center">
                                                    Delivery: +<BangladeshiTaka size={11} className="shrink-0" />
                                                    {Number(order.deliveryFee).toLocaleString()}
                                                </span>
                                            )}
                                            {order.paidAmount !== '' && order.paidAmount != null && (
                                                <span className="inline-flex items-center">
                                                    Paid: <BangladeshiTaka size={11} className="shrink-0" />
                                                    {Number(order.paidAmount || 0).toLocaleString()}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 ml-auto">
                                            <button
                                                type="button"
                                                disabled={isResumingThis}
                                                onClick={() => onRemove?.(order.id)}
                                                className="btn btn-xs h-8 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg font-semibold gap-1 cursor-pointer disabled:opacity-50"
                                            >
                                                <Trash2 size={13} />
                                                <span>Remove</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(resumingOrderId)}
                                                onClick={() => onResume?.(order)}
                                                className="btn btn-xs h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white border-none rounded-lg font-semibold gap-1 cursor-pointer disabled:opacity-60"
                                            >
                                                {isResumingThis ? (
                                                    <>
                                                        <span className="loading loading-spinner loading-xs" />
                                                        <span>Checking...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <RotateCcw size={13} />
                                                        <span>Resume Order</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end px-5 py-3 bg-white border-t border-slate-200 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl font-semibold"
                    >
                        Close
                    </button>
                </div>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="button" onClick={onClose}>close</button>
            </form>
        </dialog>
    );
};

export default HeldOrdersModal;
