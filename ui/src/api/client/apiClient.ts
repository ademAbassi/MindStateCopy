import { Capacitor } from '@capacitor/core';
import axios from "axios";
import { getKeycloak } from "../../auth/keycloak-singleton.ts";

const isNative = Capacitor.isNativePlatform();

const baseURL = isNative
  ? (import.meta.env.VITE_AI_URL || 'http://10.0.2.2:8000/ai')
  : import.meta.env.VITE_AI_URL || 'http://localhost:8000/ai';

export const apiClient = axios.create({
  baseURL,
});

apiClient.interceptors.request.use((config) => {
  const keycloak = getKeycloak();
  console.log("🚀 Axios Request →", config.url);
  console.log("🚀 token →", keycloak.token?.substring(0, 20) + "...");
  if (keycloak.authenticated && keycloak.token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${keycloak.token}`;
  }
  return config;
});

export const getAuthToken = (): string | null => {
  const keycloak = getKeycloak();
  console.log("the token is ", keycloak.token?.substring(0, 20) + "...");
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
