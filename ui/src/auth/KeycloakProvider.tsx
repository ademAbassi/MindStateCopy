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
}

const KeycloakContext = createContext<KeycloakContextType>({
    keycloak: null,
    isAuthenticated: false,
    userId: null,
    token: null,
    email: null,
    roles: [],
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const [token, setToken] = useState<string | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [email, setEmail] = useState<string | null>(null);
    const [roles, setRoles] = useState<string[]>([]);
    const [isAuthenticated, setAuthenticated] = useState(false);
   
    useEffect(() => {
  if (!keycloak.authenticated) return;

  setAuthenticated(true);
  setToken(keycloak.token || null);

  const parsed: any = keycloak.tokenParsed || {};
  setUserId(parsed.user_id || null);
  setEmail(parsed.email || null);
  setRoles(parsed.realm_access?.roles || []);

  // ---- NEW: call onboarding for super_admin ----
//   const roles = parsed.realm_access?.roles || [];
//   if (roles.includes("super_admin")) {
//     // fire-and-forget; the apiClient will attach KC token thanks to interceptor
//     apiClient.post("/users/onboard").catch((err) => {
//       // optional: log but don't block UI
//       console.error("onboard error:", err?.response?.data ?? err);
//     });
//   }
apiClient.post("/users/onboard").catch((err) => {
      // don't block UI; log for debugging
      console.error("onboard error:", err?.response?.data ?? err);
    });
}, []);

    return (
        <KeycloakContext.Provider value={{
            keycloak,
            isAuthenticated,
            userId,
            token,
            email,
            roles
        }}>
            {children}
        </KeycloakContext.Provider>
    );
};

export const useKeycloakUser = () => useContext(KeycloakContext);
