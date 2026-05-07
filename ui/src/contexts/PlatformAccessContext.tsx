import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getMyPlatformAccess, type PlatformAccess } from "../api/users";
import { useKeycloakUser } from "../auth/KeycloakProvider";

const DEFAULT_FEATURES = ["dashboard", "conversations", "agent_teams", "translator", "calendar"];

interface PlatformAccessContextValue {
    access: PlatformAccess;
    loading: boolean;
    refresh: () => Promise<void>;
    hasFeature: (feature: string) => boolean;
    hasFullCatalogueAccess: () => boolean;
    canUseCatalogueAgent: (agentIdOrKey?: string | number | null) => boolean;
}

const PlatformAccessContext = createContext<PlatformAccessContextValue>({
    access: { features: DEFAULT_FEATURES, catalogueAgentIds: [] },
    loading: false,
    refresh: async () => {},
    hasFeature: (feature) => DEFAULT_FEATURES.includes(feature),
    hasFullCatalogueAccess: () => false,
    canUseCatalogueAgent: () => false,
});

export const PlatformAccessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { isAuthenticated, roles } = useKeycloakUser();
    const [access, setAccess] = useState<PlatformAccess>({ features: DEFAULT_FEATURES, catalogueAgentIds: [] });
    const [loading, setLoading] = useState(false);
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");

    const refresh = useCallback(async () => {
        if (!isAuthenticated) return;
        setLoading(true);
        try {
            const data = await getMyPlatformAccess();
            setAccess({
                features: Array.from(new Set([...(data.features || []), ...DEFAULT_FEATURES])),
                catalogueAgentIds: data.catalogueAgentIds || [],
                defaults: data.defaults || DEFAULT_FEATURES,
            });
        } catch {
            setAccess({ features: DEFAULT_FEATURES, catalogueAgentIds: [] });
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const value = useMemo<PlatformAccessContextValue>(() => {
        const featureSet = new Set(access.features || DEFAULT_FEATURES);
        const catalogueAgents = new Set((access.catalogueAgentIds || []).map(String));
        const hasFullCatalogue = featureSet.has("catalogue") && catalogueAgents.size === 0;
        return {
            access,
            loading,
            refresh,
            hasFeature: (feature: string) => isAdmin || DEFAULT_FEATURES.includes(feature) || featureSet.has(feature),
            hasFullCatalogueAccess: () => isAdmin || hasFullCatalogue,
            canUseCatalogueAgent: (agentIdOrKey?: string | number | null) =>
                isAdmin || hasFullCatalogue || (!!agentIdOrKey && catalogueAgents.has(String(agentIdOrKey))),
        };
    }, [access, loading, refresh, isAdmin]);

    return <PlatformAccessContext.Provider value={value}>{children}</PlatformAccessContext.Provider>;
};

export const usePlatformAccess = () => useContext(PlatformAccessContext);
