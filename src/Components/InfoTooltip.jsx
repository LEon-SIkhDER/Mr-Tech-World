"use client";
import React from "react";
import * as Tooltip from "@radix-ui/react-tooltip";

const TOOLTIP_CONTENT_CLASS =
    "z-[1100] max-w-[260px] rounded-xl bg-slate-900 dark:bg-slate-800 text-slate-50 border border-slate-700/80 px-3 py-2 text-[11px] font-normal normal-case tracking-normal leading-relaxed shadow-xl print:hidden";

export function TooltipProvider({ children }) {
    return (
        <Tooltip.Provider delayDuration={400} skipDelayDuration={250}>
            {children}
        </Tooltip.Provider>
    );
}

export function TooltipWrapper({ text, side = "top", align = "center", className = "", children }) {
    if (!text) return children ?? null;

    let triggerNode;
    if (React.isValidElement(children)) {
        const existingClass = String(children.props?.className || "");
        const isInteractive =
            children.type === "button" ||
            children.type === "a" ||
            typeof children.type !== "string" ||
            existingClass.includes("cursor-pointer");
        triggerNode =
            isInteractive || existingClass.includes("cursor-default")
                ? children
                : React.cloneElement(children, {
                      className: `${existingClass} cursor-default`.trim(),
                  });
    } else {
        triggerNode = (
            <span
                tabIndex={0}
                className={`inline-block cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xs ${className}`}
            >
                {children}
            </span>
        );
    }

    return (
        <Tooltip.Root>
            <Tooltip.Trigger asChild>{triggerNode}</Tooltip.Trigger>
            <Tooltip.Portal>
                <Tooltip.Content
                    side={side}
                    align={align}
                    sideOffset={6}
                    collisionPadding={10}
                    className={TOOLTIP_CONTENT_CLASS}
                >
                    {text}
                    <Tooltip.Arrow className="fill-slate-900 dark:fill-slate-800" />
                </Tooltip.Content>
            </Tooltip.Portal>
        </Tooltip.Root>
    );
}

const InfoTooltip = TooltipWrapper;

export default InfoTooltip;
