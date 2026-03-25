import React, {createContext, useContext, useEffect, useState} from "react";
import keycloak from "./keycloak";
import { apiClient } from "../api/client/apiClient";
interface KeycloakContextType {
    keycloak: any;
    isAuthenticated: boolean;
    userId: string | null;
    token: string | null;
    email: string | null;
    roles: string[];
    plan: string | null;
}

const KeycloakContext = createContext<KeycloakContextType>({
    keycloak: null,
    isAuthenticated: false,
    userId: null,
    token: null,
    email: null,
    roles: [],
    plan: null,
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const [token, setToken] = useState<string | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [email, setEmail] = useState<string | null>(null);
    const [roles, setRoles] = useState<string[]>([]);
    const [plan, setPlan] = useState<string | null>(null);
    const [isAuthenticated, setAuthenticated] = useState(false);
   
    useEffect(() => {
        if (!keycloak.authenticated) return;

        // If the user just registered, redirect to payment before accessing the app
        // Read from cookie (Keycloak on :8080 can't write to :80 localStorage)
        try {
            const cookieMatch = document.cookie.match(/intelligo_pending_reg=([^;]+)/);
            const pending = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
            if (pending) {
                document.cookie = 'intelligo_pending_reg=;path=/;max-age=0;domain=.mindstate.tech';
                const d = JSON.parse(pending);
                const params = new URLSearchParams({
                    plan:    d.plan    || 'starter',
                    amount:  d.amount  || '79',
                    email:   d.email   || '',
                    name:    `${d.first_name} ${d.last_name}`.trim(),
                    company: d.company || '',
                });
                window.location.href = `/payment.html?${params.toString()}`;
                return;
            }
        } catch (_) {}

        // Perform onboarding first, then update state so other components
        // (like RequireDefaultWorkspace) wait for user creation in DB.
        apiClient.post("/users/onboard")
            .then(() => {
                console.log("User onboarded successfully");
            })
            .catch((err) => {
                console.error("onboard error:", err?.response?.data ?? err);
            })
            .finally(() => {
                setAuthenticated(true);
                setToken(keycloak.token || null);

                const parsed: any = keycloak.tokenParsed || {};
                setUserId(parsed.user_id || parsed.sub || null);
                setEmail(parsed.email || null);
                setRoles(parsed.realm_access?.roles || []);
                setPlan(parsed.plan || null);
            });
    }, []);

    return (
        <KeycloakContext.Provider value={{
            keycloak,
            isAuthenticated,
            userId,
            token,
            email,
            roles,
            plan
        }}>
            {children}
        </KeycloakContext.Provider>
    );
};

export const useKeycloakUser = () => useContext(KeycloakContext);
