import React from "react";
import ReactDOM from "react-dom/client";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import App from "./App";
import {KeycloakProvider} from "./auth/KeycloakProvider";
import "../index.css"; // TailwindCSS global styles

// Create a React Query client
const queryClient = new QueryClient();

// Mount the React app
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
        <QueryClientProvider client={queryClient}>
            <KeycloakProvider>
                <App/>
            </KeycloakProvider>
        </QueryClientProvider>
    </React.StrictMode>
);
