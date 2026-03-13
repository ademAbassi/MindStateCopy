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
  login: () => Promise<void>;
}

const KeycloakContext = createContext<KeycloakContextType>({
  keycloak: null,
  isAuthenticated: false,
  userId: null,
  token: null,
  email: null,
  roles: [],
  login: async () => {},
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [isAuthenticated, setAuthenticated] = useState(false);
  const onboardedUsersRef = useRef<Set<string>>(new Set());
  const onboardRecoveryAttemptedRef = useRef(false);
  const onboardRecoveryInFlightRef = useRef(false);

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
      onboardRecoveryAttemptedRef.current = false;
      onboardRecoveryInFlightRef.current = false;
      return;
    }

    setAuthenticated(true);
    setToken(keycloak.token || null);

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

    setUserId(parsedUserId);
    setEmail(parsedEmail);
    setRoles(parsed.realm_access?.roles || parsedIdToken.realm_access?.roles || []);

    console.log("[PROVIDER] resolved user identity", {
      parsedUserId,
      email: parsedEmail,
      hasRoles: Array.isArray(parsed.realm_access?.roles),
    });

    // Fallback path: if access token misses sub/user_id, ask backend to resolve identity.
    if (!parsedUserId) {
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
            setUserId(resolvedUserId);
            onboardedUsersRef.current.add(resolvedUserId);
            onboardRecoveryAttemptedRef.current = false;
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
      apiClient.post("/users/onboard").catch((err) => {
        console.error("onboard error:", err?.response?.data ?? err);
      });
    }
  };

  useEffect(() => {
    console.log("[PROVIDER] KeycloakProvider mounted – instance:", keycloak);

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

  useEffect(() => {
    if (keycloak.authenticated) {
      console.log("[PROVIDER] Detected authenticated change – updating");
      updateUserInfo();
    }
  }, [keycloak.authenticated, keycloak.token]);

  return (
    <KeycloakContext.Provider
      value={{
        keycloak,
        isAuthenticated,
        userId,
        token,
        email,
        roles,
        login,
      }}
    >
      {children}
    </KeycloakContext.Provider>
  );
};

export const useKeycloakUser = () => useContext(KeycloakContext);