import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import keycloak from "./auth/keycloak";
import { KeycloakProvider } from "./auth/KeycloakProvider";
import "../index.css";
import "./dark-mode-overrides.css";
import "./styles/design-mode-new.css";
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

    // Refresh token proactively — every 30s, refresh if expiring within 120s.
    // Also handles browser tab waking from background (setInterval may be throttled).
    setInterval(() => {
      keycloak
        .updateToken(120)
        .catch(() => {
          console.warn("Token refresh failed — redirecting to login");
          keycloak.login();
        });
    }, 30000);

    // Refresh token immediately when tab becomes visible again
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && keycloak.authenticated) {
        keycloak
          .updateToken(120)
          .catch(() => keycloak.login());
      }
    });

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
