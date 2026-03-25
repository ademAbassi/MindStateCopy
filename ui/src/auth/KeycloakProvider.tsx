import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { getKeycloak } from "./keycloak-singleton.ts";  // ← new import
import { login } from "./keycloak-mobile";
import { apiClient } from "../api/client/apiClient";

const keycloak = getKeycloak();  // shared instance

interface KeycloakContextType {
    keycloak: any;
    isAuthenticated: boolean;
    userId: string | null;
    token: string | null;
    email: string | null;
    roles: string[];
    plan: string | null;
    login: () => Promise<void>;
}

const KeycloakContext = createContext<KeycloakContextType>({
    keycloak: null,
    isAuthenticated: false,
    userId: null,
    token: null,
    email: null,
    roles: [],
    plan: null,
    login: async () => {}, 
});

const areRolesEqual = (a: string[], b: string[]) => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [plan, setPlan] = useState<string | null>(null);
  const [isAuthenticated, setAuthenticated] = useState(false);
  const onboardedUsersRef = useRef<Set<string>>(new Set());
  const onboardRecoveryAttemptedRef = useRef(false);
  const onboardRecoveryInFlightRef = useRef(false);
  const onboardFallbackResolvedRef = useRef(false);
  const currentUserIdRef = useRef<string | null>(null);
  const currentEmailRef = useRef<string | null>(null);
  const currentRolesRef = useRef<string[]>([]);
  const currentTokenRef = useRef<string | null>(null);

  const updateUserInfo = () => {
    console.log(
      "[PROVIDER] updateUserInfo called – authenticated:", keycloak.authenticated,
      "token exists:", !!keycloak.token,
      "tokenParsed exists:", !!keycloak.tokenParsed
    );

    if (!keycloak.authenticated) {
      setAuthenticated(false);
      setToken(null);
      setUserId(null);
      setEmail(null);
      setRoles([]);
      setPlan(null);
      currentUserIdRef.current = null;
      currentEmailRef.current = null;
      currentRolesRef.current = [];
      currentTokenRef.current = null;
      onboardRecoveryAttemptedRef.current = false;
      onboardRecoveryInFlightRef.current = false;
      onboardFallbackResolvedRef.current = false;
      return;
    }

    setAuthenticated(true);
    if (keycloak.token) {
      if (!currentTokenRef.current) {
        setToken(keycloak.token);
      }
      currentTokenRef.current = keycloak.token;
    } else if (currentTokenRef.current !== null) {
      currentTokenRef.current = null;
      setToken(null);
    }

    const parsed = keycloak.tokenParsed || {};
    const parsedIdToken = keycloak.idTokenParsed || {};
    const parsedUserId =
      parsed.sub ||
      parsed.user_id ||
      parsed.preferred_username ||
      parsedIdToken.sub ||
      parsedIdToken.user_id ||
      null;
    const parsedEmail = parsed.email || parsedIdToken.email || null;
    const parsedPlan = parsed.plan || parsedIdToken.plan || null;

    const parsedRoles = parsed.realm_access?.roles || parsedIdToken.realm_access?.roles || [];

    const resolvedUserId = parsedUserId || currentUserIdRef.current || null;
    const resolvedEmail = parsedEmail || currentEmailRef.current || null;
    const resolvedRoles = parsedRoles.length ? parsedRoles : currentRolesRef.current;

    if (resolvedUserId !== currentUserIdRef.current) {
      currentUserIdRef.current = resolvedUserId;
      setUserId(resolvedUserId);
    }

    if (resolvedEmail !== currentEmailRef.current) {
      currentEmailRef.current = resolvedEmail;
      setEmail(resolvedEmail);
    }

    if (!areRolesEqual(resolvedRoles, currentRolesRef.current)) {
      currentRolesRef.current = resolvedRoles;
      setRoles(resolvedRoles);
    }

    setPlan(parsedPlan);

    console.log("[PROVIDER] resolved user identity", {
      parsedUserId,
      resolvedUserId,
      email: resolvedEmail,
      hasRoles: Array.isArray(parsedRoles),
    });

    // Fallback path: if access token misses sub/user_id, ask backend to resolve identity.
    if (!parsedUserId) {
      // If we already recovered identity once in this session, don't call onboard again on refreshes.
      if (onboardFallbackResolvedRef.current) {
        return;
      }
      // If userId is already known from prior successful recovery, avoid redundant fallback.
      if (resolvedUserId && onboardedUsersRef.current.has(resolvedUserId)) {
        onboardFallbackResolvedRef.current = true;
        return;
      }
      if (onboardRecoveryAttemptedRef.current) {
        return;
      }
      if (onboardRecoveryInFlightRef.current) {
        return;
      }
      onboardRecoveryAttemptedRef.current = true;
      onboardRecoveryInFlightRef.current = true;

      apiClient
        .post("/users/onboard")
        .then((res) => {
          const resolvedUserId = res?.data?.user_id || null;
          if (resolvedUserId) {
            currentUserIdRef.current = resolvedUserId;
            setUserId(resolvedUserId);
            onboardedUsersRef.current.add(resolvedUserId);
            onboardFallbackResolvedRef.current = true;
            console.log("[PROVIDER] userId recovered from onboard response", { resolvedUserId });
          }
        })
        .catch((err) => {
          console.error("onboard fallback error:", err?.response?.data ?? err);
        })
        .finally(() => {
          onboardRecoveryInFlightRef.current = false;
        });
      return;
    }

    if (!onboardedUsersRef.current.has(parsedUserId)) {
      onboardedUsersRef.current.add(parsedUserId);
      onboardFallbackResolvedRef.current = true;
      apiClient.post("/users/onboard").catch((err) => {
        console.error("onboard error:", err?.response?.data ?? err);
      });
    }
  };

  useEffect(() => {
    console.log("[PROVIDER] KeycloakProvider mounted – instance:", keycloak);

    if (keycloak.authenticated) {
      try {
        const cookieMatch = document.cookie.match(/intelligo_pending_reg=([^;]+)/);
        const pending = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
        if (pending) {
          document.cookie = "intelligo_pending_reg=;path=/;max-age=0";
          document.cookie = "intelligo_pending_reg=;path=/;max-age=0;domain=.mindstate.tech";

          const d = JSON.parse(pending);
          const params = new URLSearchParams({
            plan: d.plan || "starter",
            amount: d.amount || "79",
            email: d.email || "",
            name: `${d.first_name} ${d.last_name}`.trim(),
            company: d.company || "",
          });
          window.location.href = `/payment.html?${params.toString()}`;
          return;
        }
      } catch (_) {
        // Ignore malformed cookie payload and continue auth bootstrap.
      }
    }

    updateUserInfo();

    const handleAuthChange = () => {
      console.log("[PROVIDER] keycloak-auth-changed received – updating");
      updateUserInfo();
    };

    window.addEventListener("keycloak-auth-changed", handleAuthChange);

    return () => {
      window.removeEventListener("keycloak-auth-changed", handleAuthChange);
    };
  }, []);

  return (
    <KeycloakContext.Provider
      value={{
        keycloak,
        isAuthenticated,
        userId,
        token,
        email,
        roles,
        plan,
        login,
      }}
    >
      {children}
    </KeycloakContext.Provider>
  );
};

export const useKeycloakUser = () => useContext(KeycloakContext);