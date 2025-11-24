import React, { createContext, useContext, useEffect, useState } from "react";
import keycloak from "./keycloak";

interface KeycloakContextType {
    keycloak: any;
    isAuthenticated: boolean;
    userId: string | null;
}

const KeycloakContext = createContext<KeycloakContextType>({
    keycloak: null,
    isAuthenticated: false,
    userId: null
});

export const KeycloakProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);

    useEffect(() => {
        keycloak.init({ onLoad: "login-required", checkLoginIframe: false }).then(auth => {
            setIsAuthenticated(auth);

            if (auth) {
                const id = keycloak.tokenParsed?.sub || null;
                setUserId(id);
                console.log("🔑 Logged user ID:", id);
            }
        });
    }, []);

    return (
        <KeycloakContext.Provider value={{ keycloak, isAuthenticated, userId }}>
            {children}
        </KeycloakContext.Provider>
    );
};

export const useKeycloakUser = () => useContext(KeycloakContext);

