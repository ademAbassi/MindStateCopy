import React, { createContext, useContext, useEffect, useState } from "react";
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
  login: async () => { },
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [isAuthenticated, setAuthenticated] = useState(false);

  const updateUserInfo = async () => {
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
      return;
    }

    setAuthenticated(true);
    setToken(keycloak.token || null);

    const parsed = keycloak.tokenParsed || {};
    setRoles(parsed.realm_access?.roles || []);

    // Fetch user info from Keycloak userinfo endpoint
    // The access token doesn't contain sub/email, so we need to fetch them
    try {
      const response = await fetch(
        `${keycloak.authServerUrl}/realms/${keycloak.realm}/protocol/openid-connect/userinfo`,
        {
          headers: {
            Authorization: `Bearer ${keycloak.token}`,
          },
        }
      );

      if (response.ok) {
        const userInfo = await response.json();
        console.log("[PROVIDER] Userinfo fetched:", userInfo);
        setUserId(userInfo.sub || null);
        setEmail(userInfo.email || parsed.preferred_username || null);
      } else {
        console.warn("[PROVIDER] Failed to fetch userinfo, using parsed token");
        setUserId(parsed.sub || parsed.user_id || null);
        setEmail(parsed.email || parsed.preferred_username || null);
      }
    } catch (err) {
      console.error("[PROVIDER] Error fetching userinfo:", err);
      // Fallback to parsed token
      setUserId(parsed.sub || parsed.user_id || null);
      setEmail(parsed.email || parsed.preferred_username || null);
    }

    apiClient.post("/users/onboard").catch((err) => {
      console.error("onboard error:", err?.response?.data ?? err);
    });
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