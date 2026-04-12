// src/api/apiClient.ts
import axios from "axios";
import keycloak from "../../auth/keycloak";

// Create ONE central axios instance
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_AI_URL,
});

// Automatically refresh & attach Keycloak token to ALL requests
apiClient.interceptors.request.use(async (config) => {
  if (keycloak.authenticated) {
    try {
      await keycloak.updateToken(60);
    } catch {
      keycloak.login();
      return Promise.reject(new Error("Token refresh failed"));
    }
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${keycloak.token}`;
  }
  return config;
});

/**
 * Get current auth token for streaming requests
 * Use this instead of importing keycloak directly in other files
 */
export const getAuthToken = (): string | null => {
  console.log("the token is ", keycloak.token);
  return keycloak.authenticated && keycloak.token ? keycloak.token : null;
};


// Build full URL from relative path (same as apiClient would use)

export const buildApiUrl = (relativePath: string): string => {
  const baseUrl = apiClient.defaults.baseURL || '';
  console.log("🚀 Base URL →", baseUrl);
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  console.log("🚀 Normalized Base URL →", normalizedBase);
  const normalizedPath = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  console.log("🚀 Normalized Path →", normalizedPath);
  console.log("🚀 Full URL →", `${normalizedBase}${normalizedPath}`);
  return `${normalizedBase}${normalizedPath}`;
};
