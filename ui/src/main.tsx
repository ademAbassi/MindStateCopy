import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import keycloak from "./auth/keycloak";
import { KeycloakProvider } from "./auth/KeycloakProvider";
import "../index.css";
import "./dark-mode-overrides.css";
import "leaflet/dist/leaflet.css";


const queryClient = new QueryClient();

// 🚀 Initialize KC FIRST, BEFORE importing anything else that fires API calls
keycloak
  .init({
    onLoad: "login-required",
    checkLoginIframe: false,
  })
  .then(async (authenticated) => {
    console.log("🔑 KC authenticated:", authenticated);
    console.log("🔑 KC token:", keycloak.token?.slice(0, 20));

    // 🚀 OPTIONAL: refresh token every minute
    setInterval(() => {
      keycloak.updateToken(30);
    }, 60000);

    // 🚀 NOW render React
    ReactDOM.createRoot(document.getElementById("root") as HTMLElement)
      .render(
        <React.StrictMode>
          <QueryClientProvider client={queryClient}>
            <KeycloakProvider>
              <App />
            </KeycloakProvider>
          </QueryClientProvider>
        </React.StrictMode>
      );
  })
  .catch((err) => console.error("KC init error:", err));
