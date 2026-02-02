import React, { createContext, useContext, useEffect, useState } from "react";
import keycloak from "./keycloak";                    // your original keycloak.ts
import { apiClient } from "../api/client/apiClient";
import { login } from "../auth/keycloak-mobile";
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

  const updateUserInfo = () => {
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

    const parsed: any = keycloak.tokenParsed || {};
    setUserId(parsed.user_id || parsed.sub || null);
    setEmail(parsed.email || null);
    setRoles(parsed.realm_access?.roles || []);

    // Onboarding call
    apiClient.post("/users/onboard").catch((err) => {
      console.error("onboard error:", err?.response?.data ?? err);
    });
  };

  useEffect(() => {
  console.log("KeycloakProvider mounted, authenticated:", keycloak.authenticated);
  updateUserInfo();
  // ... listener
}, []);

  useEffect(() => {
    updateUserInfo();

    // Listen for mobile callback success
    const handleAuthChange = () => {
      updateUserInfo();
    };

    window.addEventListener("keycloak-auth-changed", handleAuthChange);

    return () => {
      window.removeEventListener("keycloak-auth-changed", handleAuthChange);
    };
  }, []);

  return (
    <KeycloakContext.Provider value={{
      keycloak,
      isAuthenticated,
      userId,
      token,
      email,
      roles,
      login,
    }}>
      {children}
    </KeycloakContext.Provider>
  );
};

export const useKeycloakUser = () => useContext(KeycloakContext);