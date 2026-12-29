export const SHOP_TIMEZONE = "Asia/Dhaka";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getDhakaDateStr(dateInput = new Date()) {
    if (typeof dateInput === "string" && DATE_ONLY_RE.test(dateInput.trim())) {
        return dateInput.trim();
    }
    try {
        const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
        if (Number.isNaN(dt.getTime())) {
            return new Date().toLocaleDateString("en-CA", { timeZone: SHOP_TIMEZONE });
        }
        return dt.toLocaleDateString("en-CA", { timeZone: SHOP_TIMEZONE });
    } catch {
        return new Date().toLocaleDateString("en-CA", { timeZone: SHOP_TIMEZONE });
    }
}

export function shiftDhakaDays(dateStr, deltaDays) {
    const match = DATE_ONLY_RE.exec(String(dateStr || "").trim());
    if (!match) return "";
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
    const y = String(shifted.getUTCFullYear()).padStart(4, "0");
    const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
    const d = String(shifted.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function getMonthEndStr(year, month1Based) {
    const end = new Date(Date.UTC(year, month1Based, 0));
    const y = String(end.getUTCFullYear()).padStart(4, "0");
    const m = String(end.getUTCMonth() + 1).padStart(2, "0");
    const d = String(end.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function getDhakaPresetRange(presetId, refDate = new Date()) {
    const todayStr = getDhakaDateStr(refDate);
    const [year, month] = todayStr.split("-").map(Number);

    switch (presetId) {
        case "all":
            return { startDate: "", endDate: "" };
        case "today":
            return { startDate: todayStr, endDate: todayStr };
        case "yesterday": {
            const yestStr = shiftDhakaDays(todayStr, -1);
            return { startDate: yestStr, endDate: yestStr };
        }
        case "last7days":
            return { startDate: shiftDhakaDays(todayStr, -6), endDate: todayStr };
        case "last30days":
            return { startDate: shiftDhakaDays(todayStr, -29), endDate: todayStr };
        case "thisMonth": {
            const startStr = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
            return { startDate: startStr, endDate: getMonthEndStr(year, month) };
        }
        case "lastMonth": {
            const prevYear = month === 1 ? year - 1 : year;
            const prevMonth = month === 1 ? 12 : month - 1;
            const startStr = `${String(prevYear).padStart(4, "0")}-${String(prevMonth).padStart(2, "0")}-01`;
            return { startDate: startStr, endDate: getMonthEndStr(prevYear, prevMonth) };
        }
        case "thisYear":
            return { startDate: `${String(year).padStart(4, "0")}-01-01`, endDate: todayStr };
        default:
            return null;
    }
}
