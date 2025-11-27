import React, { createContext, useContext, useEffect, useState } from "react";
import keycloak from "./keycloak";

interface KeycloakContextType {
  keycloak: any;
  isAuthenticated: boolean;
  userId: string | null;
  token: string | null;
  email: string | null;
  roles: string[];
}

const KeycloakContext = createContext<KeycloakContextType>({
  keycloak: null,
  isAuthenticated: false,
  userId: null,
  token: null,
  email: null,
  roles: [],
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  console.log("🔑 Provider → authenticated:", keycloak.authenticated);
  console.log("🔑 Provider → token:", keycloak.token?.slice(0, 20));

  useEffect(() => {
    keycloak
      .init({ onLoad: "login-required", checkLoginIframe: false })
      .then((auth) => {
        setIsAuthenticated(auth);

        if (auth) {
          const parsed: any = keycloak.tokenParsed || {};
          const id = parsed.sub || null;
          const userEmail = parsed.email || null;
          const realmRoles: string[] = parsed.realm_access?.roles || [];

          setUserId(id);
          setToken(keycloak.token || null);
          setEmail(userEmail);
          setRoles(realmRoles);

          console.log("🔑 Logged user ID:", id);
          console.log("📧 Email:", userEmail);
          console.log("🎭 Roles:", realmRoles);
        }
      });
  }, []);

  return (
    <KeycloakContext.Provider value={{ keycloak, isAuthenticated, userId, token, email, roles }}>
      {children}
    </KeycloakContext.Provider>
  );
};

export const useKeycloakUser = () => useContext(KeycloakContext);
