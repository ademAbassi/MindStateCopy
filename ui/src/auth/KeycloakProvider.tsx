import React, { useEffect, useState } from "react";
import keycloak from "./keycloak";

interface Props {
    children: React.ReactNode;
}

export const KeycloakProvider: React.FC<Props> = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    useEffect(() => {
        keycloak
            .init({ onLoad: "login-required", checkLoginIframe: false })
            .then(auth => setIsAuthenticated(auth));
    }, []);

    if (!isAuthenticated) return <div>Loading authentication...</div>;

    return <>{children}</>;
};
