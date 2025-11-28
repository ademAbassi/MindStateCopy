// src/api/apiClient.ts
import axios from "axios";
import keycloak from "../auth/keycloak";

// Create ONE central axios instance
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_AI_URL,
});

// Automatically attach Keycloak token to ALL requests
apiClient.interceptors.request.use((config) => {
  console.log("🚀 Axios Request →", config.url);
  console.log("🚀 Token sent →", keycloak.token?.slice(0, 20));
  if (keycloak.authenticated && keycloak.token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${keycloak.token}`;
  }
  return config;
});
