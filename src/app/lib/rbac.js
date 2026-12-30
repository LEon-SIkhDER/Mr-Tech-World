export const STAFF_ALLOWED_ROUTES = [
    "/",
    "/pos",
    "/sales-report",
    "/retailer",
    "/return",
    "/all-exchange",
    "/new-exchange",
];

export function normalizeRole(role) {
    return String(role || "staff").trim().toLowerCase() === "admin" ? "admin" : "staff";
}

export function isAdminRole(role) {
    return normalizeRole(role) === "admin";
}

function normalizePathname(pathname) {
    const raw = String(pathname || "/").trim();
    if (!raw || raw === "/") return "/";
    return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function canAccessRoute(role, pathname) {
    if (isAdminRole(role)) return true;

    const cleanPath = normalizePathname(pathname);
    return STAFF_ALLOWED_ROUTES.some((route) => {
        if (route === "/") return cleanPath === "/";
        return cleanPath === route || cleanPath.startsWith(`${route}/`);
    });
}

export function filterNavLinksByRole(navLinks, role) {
    if (!Array.isArray(navLinks)) return [];
    if (isAdminRole(role)) return navLinks;

    return navLinks.reduce((acc, link) => {
        if (Array.isArray(link.subLinks)) {
            const allowedSubs = link.subLinks.filter((sub) => canAccessRoute(role, sub.to));
            if (allowedSubs.length > 0) {
                acc.push({ ...link, subLinks: allowedSubs });
            }
            return acc;
        }

        if (link.to && canAccessRoute(role, link.to)) {
            acc.push(link);
        }
        return acc;
    }, []);
}
