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
    // id_token contains user claims (sub, email, preferred_username)
    // access_token does NOT contain these claims
    const idParsed = keycloak.idTokenParsed || {};
    console.log("[PROVIDER] idTokenParsed:", idParsed);

    setUserId(idParsed.sub || parsed.sub || null);
    setEmail(idParsed.email || idParsed.preferred_username || parsed.email || null);
    setRoles(parsed.realm_access?.roles || []);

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