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
    if (/^https?:\/\//i.test(url)) return url;
    try {
        return buildApiUrl(url);
    } catch {
        return url;
    }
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
