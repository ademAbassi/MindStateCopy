import Keycloak from "keycloak-js";
import { Capacitor } from '@capacitor/core';

let keycloakInstance: Keycloak.KeycloakInstance | null = null;

export const getKeycloak = (): Keycloak.KeycloakInstance => {
  if (!keycloakInstance) {
    const isNative = Capacitor.isNativePlatform();
    keycloakInstance = new Keycloak({
      url: isNative 
        ? 'http://10.0.2.2:8080'
        : import.meta.env.VITE_KEYCLOAK_URL,
      realm: import.meta.env.VITE_KEYCLOAK_REALM,
      clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
    });
    console.log("[KEYCLOAK SINGLETON] Created new instance");
  }
  return keycloakInstance;
};