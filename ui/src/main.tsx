import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { KeycloakProvider } from "./auth/KeycloakProvider";
import { initKeycloak, login } from "./auth/keycloak-mobile";   // ← new import
import "../index.css";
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

initKeycloak()
  .then(async (kc) => {
    console.log("🔑 Keycloak initialized. Authenticated:", kc.authenticated);

    setInterval(() => {
      kc.updateToken(30).catch(() => {});
    }, 60000);
console.log("Rendering React root now");
    ReactDOM.createRoot(rootElement).render(
      //<React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <KeycloakProvider>
            <App />
          </KeycloakProvider>
        </QueryClientProvider>
      //</React.StrictMode>
    );
    console.log("React render called");
  })
  .catch((err) => {
    console.error("Keycloak init failed:", err);
  });

// Optional: add a global listener to force re-render of KeycloakProvider after mobile callback
window.addEventListener("keycloak-auth-changed", () => {
  // This forces a re-render in your KeycloakProvider if needed
  console.log("Rendering React root now");
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    //<React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <KeycloakProvider>
          <App />
        </KeycloakProvider>
      </QueryClientProvider>
    //</React.StrictMode>
  );
  console.log("React render called");
});