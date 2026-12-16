const customizeImageWidth = (url, width) => {
    const rawUrl = typeof url === "string" ? url : url?.url;
    if (!rawUrl || typeof rawUrl !== "string") return url;
    if (!width || !rawUrl.includes("/image/upload/")) return rawUrl;
    return rawUrl.replace(
        "/image/upload/",
        `/image/upload/w_${width}/`
    );
};

export default customizeImageWidth;
