import Keycloak from "keycloak-js";
import { Browser } from '@capacitor/browser';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import CryptoJS from 'crypto-js';
import { jwtDecode } from 'jwt-decode';
import { getKeycloak } from "./keycloak-singleton.ts";
const baseUrl = import.meta.env.VITE_AI_URL;
console.log("AI URL from env:", baseUrl);
const keycloak = getKeycloak();  // ← shared instance

export const initKeycloak = async () => {
  const isNative = Capacitor.isNativePlatform();

  await keycloak.init({
    onLoad: isNative ? undefined : "login-required",
    checkLoginIframe: false,
    pkceMethod: "S256",
  });

  if (isNative) {
    App.addListener("appUrlOpen", async (event) => {
      const redirectUri = 'mindstate://callback';
      if (!event.url.startsWith(redirectUri)) return;

      const urlObj = new URL(event.url);
      const code = urlObj.searchParams.get("code");
      const error = urlObj.searchParams.get("error");

      if (error) {
        console.error("Auth error from Keycloak:", urlObj.searchParams.get("error_description"));
        return;
      }

      if (!code) return;

      const codeVerifier = localStorage.getItem('pkce_verifier');
      if (!codeVerifier) {
        console.error("No code_verifier found");
        return;
      }

      try {
        // Get the AI URL from environment
        const aiUrl = import.meta.env.VITE_AI_URL;
        console.log("AI URL from env:", aiUrl);

        // Parse the URL properly to get protocol and host
        let authBaseUrl: string;
        try {
          const url = new URL(aiUrl);
          authBaseUrl = `${url.protocol}//${url.host}`;
        } catch (e) {
          console.error("Failed to parse VITE_AI_URL:", aiUrl, e);
          // Fallback to string replace if URL parsing fails
          authBaseUrl = aiUrl.replace('/ai', '');
        }

        console.log("Auth base URL:", authBaseUrl);
        console.log("Token exchange URL:", `${authBaseUrl}/auth/token-exchange`);

        const tokenResponse = await fetch(
          `${authBaseUrl}/auth/token-exchange`, // your FastAPI endpoint
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code,
              code_verifier: codeVerifier,
              redirect_uri: redirectUri,
            }),
          }
        );

        if (!tokenResponse.ok) {
          const err = await tokenResponse.text();
          throw new Error(`Proxy token error: ${tokenResponse.status} - ${err}`);
        }

        const tokens = await tokenResponse.json();
        console.log('Token exchange response keys:', Object.keys(tokens));
        console.log('Has id_token:', !!tokens.id_token);

        if (tokens.access_token) {
          keycloak.token = tokens.access_token;
          keycloak.refreshToken = tokens.refresh_token || null;
          keycloak.idToken = tokens.id_token || null;
          keycloak.authenticated = true;

          console.log("After set authenticated:", keycloak.authenticated);

          try {
            keycloak.tokenParsed = jwtDecode(tokens.access_token);
            console.log('Decoded access token:', keycloak.tokenParsed);
          } catch (e) {
            console.error('JWT decode failed:', e);
          }

          // Also decode id_token which contains user claims (sub, email, preferred_username)
          if (tokens.id_token) {
            try {
              keycloak.idTokenParsed = jwtDecode(tokens.id_token);
              console.log('Decoded id_token:', keycloak.idTokenParsed);
            } catch (e) {
              console.error('id_token decode failed:', e);
            }
          }

          // Override updateToken to proxy refresh through backend (needs client_secret)
          keycloak.updateToken = async (minValidity: number): Promise<boolean> => {
            if (!keycloak.refreshToken) return false;

            const parsed = keycloak.tokenParsed;
            if (parsed?.exp) {
              const now = Math.floor(Date.now() / 1000);
              if (parsed.exp - now > minValidity) return false; // still valid
            }

            console.log("[REFRESH] Refreshing token via backend proxy");
            try {
              const refreshResp = await fetch(
                `${authBaseUrl}/auth/token-refresh`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    refresh_token: keycloak.refreshToken,
                  }),
                }
              );

              if (!refreshResp.ok) {
                console.error("[REFRESH] Failed:", refreshResp.status);
                return false;
              }

              const newTokens = await refreshResp.json();
              keycloak.token = newTokens.access_token;
              keycloak.refreshToken = newTokens.refresh_token || keycloak.refreshToken;
              keycloak.idToken = newTokens.id_token || keycloak.idToken;
              keycloak.tokenParsed = jwtDecode(newTokens.access_token);

              if (newTokens.id_token) {
                keycloak.idTokenParsed = jwtDecode(newTokens.id_token);
              }

              console.log("[REFRESH] Token refreshed successfully");
              window.dispatchEvent(new Event("keycloak-auth-changed"));
              return true;
            } catch (err) {
              console.error("[REFRESH] Error:", err);
              return false;
            }
          };

          console.log("Authenticated set to true – dispatching event");
          window.dispatchEvent(new Event("keycloak-auth-changed"));

          // Optional microtask
          setTimeout(() => {
            console.log("Dispatching event after microtask");
            window.dispatchEvent(new Event("keycloak-auth-changed"));
          }, 0);
        }

        localStorage.removeItem('pkce_verifier');
      } catch (err) {
        console.error("Token exchange failed:", err);
      } finally {
        Browser.close();
      }
    });
  }

  return keycloak;
};

export const login = async () => {
  const isNative = Capacitor.isNativePlatform();

  if (isNative) {
    const codeVerifier = CryptoJS.lib.WordArray.random(32).toString(CryptoJS.enc.Base64url);
    const codeChallenge = CryptoJS.SHA256(codeVerifier)
      .toString(CryptoJS.enc.Base64url)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const state = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
    const nonce = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);

    const baseUrl = import.meta.env.VITE_KEYCLOAK_URL;
    const realm = keycloak.realm;
    const clientId = keycloak.clientId;
    const redirectUri = 'mindstate://callback';

    const loginUrl = `${baseUrl}/realms/${realm}/protocol/openid-connect/auth` +
      `?client_id=${encodeURIComponent(clientId!)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code` +
      `&scope=${encodeURIComponent('openid email profile')}` +
      `&state=${encodeURIComponent(state)}` +
      `&nonce=${encodeURIComponent(nonce)}` +
      `&code_challenge_method=S256` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}`;

    console.log('Opening PKCE login URL:', loginUrl);
    console.log('Verifier (save for exchange):', codeVerifier);

    localStorage.setItem('pkce_verifier', codeVerifier);

    await Browser.open({ url: loginUrl, windowName: '_blank' });
  } else {
    await keycloak.login();
  }
};

export default keycloak;