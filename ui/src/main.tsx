import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { KeycloakProvider } from "./auth/KeycloakProvider";
import { initKeycloak, refreshAccessToken } from "./auth/keycloak-mobile";
import "../index.css";
import "./dark-mode-overrides.css";
import "leaflet/dist/leaflet.css";
import { Crypto } from '@peculiar/webcrypto';

if (typeof window !== 'undefined') {
  const hasCrypto = !!window.crypto;
  const hasSubtle = hasCrypto && !!window.crypto.subtle;

  if (!hasCrypto || !hasSubtle) {
    console.log('Polyfilling Web Crypto API in Capacitor WebView');

    // Use defineProperty to force override even if it's a getter-only
    Object.defineProperty(window, 'crypto', {
      value: new Crypto(),
      writable: true,       // allow future changes if needed
      configurable: true,   // allow re-definition
      enumerable: true,
    });
  }
}
const queryClient = new QueryClient();

const rootElement = document.getElementById("root") as HTMLElement;

if (typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__) {
  import("@tauri-apps/plugin-log")
    .then(({ attachConsole }) => attachConsole())
    .catch((err) => {
      console.warn("Failed to attach Tauri console logger:", err);
    });
}

initKeycloak()
  .then(async (kc) => {
    console.log("🔑 Keycloak initialized. Authenticated:", kc.authenticated);

    setInterval(() => {
      if (!kc.authenticated) return;
      refreshAccessToken().catch((err) => {
        console.error("Token refresh failed:", err);
      });
    }, 60000);

    console.log("Rendering React root now");
    ReactDOM.createRoot(rootElement).render(
      // <React.StrictMode>   ← keep commented if you want
        <QueryClientProvider client={queryClient}>
          <KeycloakProvider>
            <App />
          </KeycloakProvider>
        </QueryClientProvider>
      // </React.StrictMode>
    );
    console.log("React render called");
  })
  .catch((err) => {
    console.error("Keycloak init failed:", err);
  });