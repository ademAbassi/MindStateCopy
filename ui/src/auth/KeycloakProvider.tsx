import React, {createContext, useContext, useEffect, useState} from "react";
import keycloak from "./keycloak";
import { apiClient } from "../api/client/apiClient";
import BootSplash from "../components/BootSplash/BootSplash";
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
        let trialNotifyPromise: Promise<any> | null = null;
        try {
            const pendingStorageKey = "intelligo_pending_reg";
            const cookieMatch = document.cookie.match(/intelligo_pending_reg=([^;]+)/);
            const pending = cookieMatch
                ? decodeURIComponent(cookieMatch[1])
                : localStorage.getItem(pendingStorageKey);
            // Diagnostic — visible in browser DevTools to see the trial flow
            console.log("[trial] pending cookie:", pending);
            if (pending) {
                const isProd = location.hostname.endsWith('mindstate.tech');
                const d = JSON.parse(pending);
                localStorage.setItem(pendingStorageKey, JSON.stringify(d));

                const clearPendingRegistration = () => {
                    // Match the scope used by the register page so the clear actually deletes the cookie:
                    // on prod the cookie has domain=.mindstate.tech, on localhost it's host-only.
                    document.cookie = 'intelligo_pending_reg=;path=/;max-age=0' + (isProd ? ';domain=.mindstate.tech' : '');
                    localStorage.removeItem(pendingStorageKey);
                };

                // Trial plan: skip payment page, notify backend directly (sets trial_expires), then proceed
                if (d.plan === 'trial') {
                    trialNotifyPromise = fetch('/ai/registration/notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            first_name: d.first_name || '',
                            last_name: d.last_name || '',
                            email: d.email || '',
                            company: d.company || '',
                            plan: 'trial',
                            amount: '0',
                            payment_method: 'trial',
                        }),
                    })
                        .then(async (response) => {
                            const result = await response.json().catch(() => ({}));
                            if (!response.ok || result.welcome_sent === false || result.admin_notified === false) {
                                throw new Error(result.error || "registration notification failed");
                            }
                            clearPendingRegistration();
                            return result;
                        })
                        .catch((err) => {
                            console.warn("[trial] notify error, will retry on next app load:", err);
                            return null;
                        });
                    // Don't redirect to payment — let the app load normally
                } else {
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
            }
        } catch (_) {}

        // Wait for trial notification to complete (if any) before onboarding,
        // so trial_expires is set in Keycloak before the user enters the app.
        const doOnboard = () => apiClient.post("/users/onboard")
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

        if (trialNotifyPromise) {
            trialNotifyPromise.then(doOnboard);
        } else {
            doOnboard();
        }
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
            {isAuthenticated ? children : <BootSplash />}
        </KeycloakContext.Provider>
    );
};

export const useKeycloakUser = () => useContext(KeycloakContext);
