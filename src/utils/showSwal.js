import Swal from "sweetalert2";

const mtwClasses = {
    popup: "mtw-swal-popup",
    title: "mtw-swal-title",
    htmlContainer: "mtw-swal-text",
    confirmButton: "mtw-swal-confirm",
    cancelButton: "mtw-swal-cancel",
};

const ensureButtonStyles = () => {
    if (typeof document === "undefined") return;
    const styleId = "mtw-swal-button-styles";
    if (document.getElementById(styleId)) return;

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
        .swal2-actions { gap: 10px; }
        .swal2-actions .swal2-styled { margin: 0 !important; }
        .swal2-popup .mtw-swal-confirm {
            background: var(--swal-accent, var(--dialog-confirm)) !important;
            border: 1px solid var(--swal-accent, var(--dialog-confirm)) !important;
            color: var(--dialog-confirm-text) !important;
            box-shadow: 0 5px 14px color-mix(in srgb, var(--swal-accent, var(--dialog-confirm)) 28%, transparent) !important;
        }
        .swal2-popup .mtw-swal-confirm:hover {
            filter: brightness(0.94);
            transform: translateY(-1px);
        }
        .swal2-popup .mtw-swal-cancel {
            background: var(--dialog-bg) !important;
            border: 1px solid var(--dialog-border) !important;
            color: var(--dialog-text) !important;
            box-shadow: none !important;
        }
        .swal2-popup .mtw-swal-cancel:hover {
            background: color-mix(in srgb, var(--dialog-bg) 92%, var(--dialog-text)) !important;
        }
        .swal2-popup .mtw-swal-confirm:active,
        .swal2-popup .mtw-swal-cancel:active {
            transform: scale(0.98);
        }
        .swal2-popup .mtw-swal-confirm:focus-visible,
        .swal2-popup .mtw-swal-cancel:focus-visible {
            outline: 3px solid color-mix(in srgb, var(--swal-accent, var(--dialog-confirm)) 45%, transparent) !important;
            outline-offset: 2px;
        }
        @media (max-width: 640px) {
            .swal2-actions { width: 100%; }
            .swal2-actions .swal2-styled {
                flex: 1 1 0;
                min-width: 0;
                padding-inline: 12px;
                white-space: nowrap;
            }
        }
        @media (prefers-reduced-motion: reduce) {
            .swal2-popup .mtw-swal-confirm,
            .swal2-popup .mtw-swal-cancel {
                transition: none !important;
            }
            .swal2-popup .mtw-swal-confirm:hover,
            .swal2-popup .mtw-swal-cancel:hover,
            .swal2-popup .mtw-swal-confirm:active,
            .swal2-popup .mtw-swal-cancel:active {
                transform: none !important;
                filter: none !important;
            }
        }
    `;
    document.head.appendChild(style);
};

const styleButton = (button) => {
    if (!button) return;

    Object.assign(button.style, {
        minHeight: "44px",
        borderRadius: "12px",
        padding: "10px 16px",
        fontSize: "14px",
        fontWeight: "600",
        transition: "transform 140ms ease, filter 140ms ease, background-color 140ms ease",
    });
};

/** Show a SweetAlert styled with Mr Tech World's active light or dark theme. */
const showSwal = (options = {}) => {
    const {
        customClass = {},
        didOpen: onDidOpen,
        willClose: onWillClose,
        ...overrides
    } = options;
    let constrainHeight;
    ensureButtonStyles();

    const accentColor = overrides.confirmButtonColor || "var(--dialog-confirm)";

    return Swal.fire({
        background: "var(--dialog-bg)",
        color: "var(--dialog-text)",
        confirmButtonColor: accentColor,
        cancelButtonColor: "var(--dialog-bg)",
        width: "min(32rem, calc(100vw - 32px))",
        padding: "24px",
        buttonsStyling: true,
        reverseButtons: true,
        scrollbarPadding: false,
        heightAuto: false,
        ...overrides,
        customClass: {
            ...mtwClasses,
            ...customClass,
        },
        didOpen: (popup) => {
            popup.style.setProperty("--swal-accent", accentColor);
            Object.assign(popup.style, {
                position: "relative",
                borderRadius: "20px",
                border: "1px solid var(--dialog-border)",
                boxShadow: "var(--dialog-shadow)",
                fontFamily: "inherit",
                boxSizing: "border-box",
                overflowY: "auto",
            });

            constrainHeight = () => {
                const viewportHeight = window.innerHeight;
                const isMobile = window.matchMedia("(max-width: 640px)").matches;
                const maxHeight = Math.max(
                    1,
                    viewportHeight - (isMobile ? 48 : 32),
                );

                popup.style.maxHeight = `${maxHeight}px`;
                popup.style.padding = isMobile ? "16px" : "24px";

                const icon = Swal.getIcon();
                const title = Swal.getTitle();
                const message = Swal.getHtmlContainer();
                const actions = Swal.getActions();

                if (icon) {
                    Object.assign(icon.style, {
                        width: "80px",
                        height: "80px",
                        margin: isMobile ? "12px auto 8px" : "20px auto 12px",
                    });
                    icon.style.setProperty("--swal2-icon-zoom", isMobile ? "0.55" : "1");
                }
                if (title) {
                    Object.assign(title.style, {
                        fontSize: "24px",
                        margin: isMobile ? "8px 0" : "0.8em 0 0",
                        lineHeight: "1.3",
                    });
                }
                if (message) {
                    Object.assign(message.style, {
                        fontSize: isMobile ? "13px" : "14px",
                        lineHeight: "1.45",
                        maxHeight: "none",
                        overflowY: "visible",
                        margin: isMobile ? "4px 0 0" : "1em 0 0",
                    });
                }
                if (actions) {
                    actions.style.marginTop = isMobile ? "12px" : "1.25em";
                }
            };
            constrainHeight();
            window.addEventListener("resize", constrainHeight);

            const accentLine = document.createElement("div");
            accentLine.setAttribute("aria-hidden", "true");
            Object.assign(accentLine.style, {
                position: "absolute",
                top: "0",
                left: "24px",
                right: "24px",
                height: "2px",
                borderRadius: "999px",
                background:
                    "linear-gradient(90deg, transparent 0%, var(--swal-accent, var(--dialog-confirm)) 50%, transparent 100%)",
                pointerEvents: "none",
            });
            popup.prepend(accentLine);

            styleButton(Swal.getConfirmButton());
            styleButton(Swal.getCancelButton());
            onDidOpen?.(popup);
        },
        willClose: (popup) => {
            if (constrainHeight) {
                window.removeEventListener("resize", constrainHeight);
            }
            onWillClose?.(popup);
        },
    });
};

export default showSwal;
