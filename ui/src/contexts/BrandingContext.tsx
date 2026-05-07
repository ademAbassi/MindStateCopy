import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";
import { Branding } from "../types";
import { getMyBranding } from "../api/clients";
import { useKeycloakUser } from "../auth/KeycloakProvider";
import { buildApiUrl } from "../api/client/apiClient";

/* ────────────────────────────────────────────────────────────────
   Default MindState / Intelligo branding — used when a tenant has
   no overrides set. Matches the existing pink/orange identity.
   ──────────────────────────────────────────────────────────────── */
export const DEFAULT_BRANDING: {
    primary_color: string;
    accent_color: string;
    gradient_from: string;
    gradient_to: string;
} = {
    primary_color: "#C43A92",
    accent_color: "#EF4D7A",
    gradient_from: "#F5822E",
    gradient_to: "#C43A92",
};

interface BrandingContextValue {
    branding: Branding;
    isCustomBranded: boolean;
    refresh: () => Promise<void>;
    /** super admin: optimistically apply preview branding without persisting */
    previewBranding: (b: Branding | null) => void;
}

const BrandingContext = createContext<BrandingContextValue>({
    branding: {},
    isCustomBranded: false,
    refresh: async () => {},
    previewBranding: () => {},
});

/** Resolve a backend-relative path to the absolute API URL when needed. */
function absolutize(url: string | null | undefined): string | null {
    if (!url) return null;
    if (/^(https?:|blob:|data:)/i.test(url)) return url;
    try {
        return buildApiUrl(url);
    } catch {
        return url;
    }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const normalized = hex.replace("#", "").trim();
    const value =
        normalized.length === 3
            ? normalized.split("").map((char) => `${char}${char}`).join("")
            : normalized;
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
    return {
        r: parseInt(value.slice(0, 2), 16),
        g: parseInt(value.slice(2, 4), 16),
        b: parseInt(value.slice(4, 6), 16),
    };
}

function rgba(hex: string, alpha: number, fallback: string) {
    const rgb = hexToRgb(hex);
    return rgb ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})` : fallback;
}

function applyCssVars(b: Branding) {
    const root = document.documentElement;
    const primary = b.primary_color || DEFAULT_BRANDING.primary_color;
    const accent = b.accent_color || DEFAULT_BRANDING.accent_color;
    const gradFrom = b.gradient_from || DEFAULT_BRANDING.gradient_from;
    const gradTo = b.gradient_to || DEFAULT_BRANDING.gradient_to;

    root.style.setProperty("--brand-primary", primary);
    root.style.setProperty("--brand-accent", accent);
    root.style.setProperty("--brand-gradient-from", gradFrom);
    root.style.setProperty("--brand-gradient-to", gradTo);
    root.style.setProperty(
        "--brand-gradient",
        `linear-gradient(100deg, ${gradFrom} 0%, ${accent} 55%, ${gradTo} 100%)`
    );

    // Map onto the legacy variables already used in Sidebar.css / others
    root.style.setProperty("--button-purple", primary);
    root.style.setProperty("--primary-purple", accent);
    root.style.setProperty("--primary-pink", accent);
    root.style.setProperty("--secondary-violet", accent);
    root.style.setProperty("--orange", gradFrom);
    root.style.setProperty("--purple", primary);
    root.style.setProperty("--purple-dark", primary);
    root.style.setProperty("--color-purple-primary", primary);
    root.style.setProperty("--color-purple-dark", primary);
    root.style.setProperty("--color-purple-light", rgba(primary, 0.08, "rgba(196, 58, 146, 0.08)"));
    root.style.setProperty("--insight-primary", primary);
    root.style.setProperty("--qa-primary", primary);
    root.style.setProperty("--smartdocs-primary", primary);
    root.style.setProperty("--legal-primary", primary);
    root.style.setProperty("--travel-primary", primary);
    root.style.setProperty("--scrapper-primary", primary);
    root.style.setProperty("--gradient-pink-purple", `linear-gradient(135deg, ${gradFrom} 0%, ${accent} 55%, ${primary} 100%)`);
    root.style.setProperty("--gradient-pink-purple-hover", `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`);
    root.style.setProperty("--ms-gradient", `linear-gradient(100deg, ${gradFrom} 0%, ${accent} 55%, ${primary} 100%)`);
    root.style.setProperty("--brand-primary-rgb", hexToRgb(primary) ? `${hexToRgb(primary)!.r}, ${hexToRgb(primary)!.g}, ${hexToRgb(primary)!.b}` : "196, 58, 146");
    root.style.setProperty("--brand-accent-rgb", hexToRgb(accent) ? `${hexToRgb(accent)!.r}, ${hexToRgb(accent)!.g}, ${hexToRgb(accent)!.b}` : "239, 77, 122");
    root.style.setProperty("--brand-ring", rgba(primary, 0.16, "rgba(196, 58, 146, 0.16)"));

    // New-design tokens: keep every shared surface aligned with tenant branding.
    root.style.setProperty("--nd-accent", gradFrom);
    root.style.setProperty("--nd-accent-hover", primary);
    root.style.setProperty("--nd-accent-grad", `linear-gradient(100deg, ${gradFrom} 0%, ${accent} 55%, ${primary} 100%)`);
    root.style.setProperty("--nd-accent-ring", rgba(primary, 0.18, "rgba(196, 58, 146, 0.18)"));
}

export const BrandingProvider: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    const { isAuthenticated } = useKeycloakUser();
    const [branding, setBranding] = useState<Branding>({});
    const [previewOverride, setPreviewOverride] = useState<Branding | null>(null);

    const refresh = useCallback(async () => {
        try {
            const data = await getMyBranding();
            setBranding({
                ...data,
                logo_url: absolutize(data.logo_url),
                icon_url: absolutize(data.icon_url),
            });
        } catch (err) {
            // silent fall back to defaults
            console.warn("Branding: failed to fetch, using defaults", err);
            setBranding({});
        }
    }, []);

    useEffect(() => {
        if (isAuthenticated) {
            refresh();
        } else {
            setBranding({});
        }
    }, [isAuthenticated, refresh]);

    const effective = previewOverride ?? branding;

    useEffect(() => {
        applyCssVars(effective);
    }, [effective]);

    const previewBranding = useCallback((b: Branding | null) => {
        setPreviewOverride(
            b
                ? {
                      ...b,
                      logo_url: absolutize(b.logo_url),
                      icon_url: absolutize(b.icon_url),
                  }
                : null
        );
    }, []);

    const value = useMemo<BrandingContextValue>(
        () => ({
            branding: effective,
            isCustomBranded: !!(effective.logo_url || effective.icon_url || effective.primary_color),
            refresh,
            previewBranding,
        }),
        [effective, refresh, previewBranding]
    );

    return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
};

export const useBranding = () => useContext(BrandingContext);
