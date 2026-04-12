import { useState, useEffect, useCallback } from "react";

/**
 * Design mode: 'legacy' = ancien design (light/dark classique)
 *              'new'    = nouveau design MindState v2 (dark premium)
 *
 * Persisté dans localStorage sous la clé "mindstate-design-mode".
 * Appliqué via l'attribut data-design-mode sur <html>.
 */
export type DesignMode = "legacy" | "new";

const STORAGE_KEY = "mindstate-design-mode";

function getInitialMode(): DesignMode {
    if (typeof window === "undefined") return "legacy";
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "legacy" || stored === "new") return stored;
    // Par défaut : ancien design pour ne pas surprendre les utilisateurs existants
    return "legacy";
}

export function useDesignMode() {
    const [designMode, setDesignModeState] = useState<DesignMode>(getInitialMode);

    const applyMode = useCallback((mode: DesignMode) => {
        document.documentElement.setAttribute("data-design-mode", mode);
        localStorage.setItem(STORAGE_KEY, mode);
    }, []);

    useEffect(() => {
        applyMode(designMode);
    }, [designMode, applyMode]);

    const toggleDesignMode = useCallback(() => {
        setDesignModeState((prev) => (prev === "legacy" ? "new" : "legacy"));
    }, []);

    const setDesignMode = useCallback((mode: DesignMode) => {
        setDesignModeState(mode);
    }, []);

    return { designMode, toggleDesignMode, setDesignMode };
}
