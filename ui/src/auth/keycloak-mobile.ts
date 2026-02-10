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

/**
 * Setup the custom updateToken override to use backend proxy for token refresh.
 * This ensures all token refresh requests include the client_secret via the backend.
 */
const setupTokenRefreshProxy = () => {
  const aiUrl = import.meta.env.VITE_AI_URL;

  // Parse the URL to get the auth base URL
  let authBaseUrl: string;
  try {
    const url = new URL(aiUrl);
    authBaseUrl = `${url.protocol}//${url.host}`;
  } catch (e) {
    console.error("Failed to parse VITE_AI_URL:", aiUrl, e);
    authBaseUrl = aiUrl.replace('/ai', '');
  }

  // Override updateToken to always use backend proxy (which has the client_secret)
  keycloak.updateToken = async (minValidity: number): Promise<boolean> => {
    if (!keycloak.refreshToken) {
      console.log("[REFRESH] No refresh token available");
      return false;
    }

    const parsed = keycloak.tokenParsed;
    if (parsed?.exp) {
      const now = Math.floor(Date.now() / 1000);
      if (parsed.exp - now > minValidity) {
        console.log("[REFRESH] Token still valid, no refresh needed");
        return false; // still valid
      }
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
        const errorText = await refreshResp.text();
        console.error("[REFRESH] Error details:", errorText);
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

  console.log("[SETUP] Token refresh proxy configured");
};

export const initKeycloak = async () => {
  const isNative = Capacitor.isNativePlatform();

  // Setup the token refresh proxy BEFORE init to ensure it's used by any automatic refresh
  setupTokenRefreshProxy();

  await keycloak.init({
    onLoad: isNative ? undefined : "login-required",
    checkLoginIframe: false,
    pkceMethod: "S256",
  });

  if (isNative) {
    App.addListener("appUrlOpen", async (event) => {
      console.log("[DEEP LINK] appUrlOpen event received");
      console.log("[DEEP LINK] Event URL:", event.url);

      const redirectUri = 'mindstate://callback';

      // Check if this is our callback
      if (!event.url.startsWith(redirectUri)) {
        console.log("[DEEP LINK] URL doesn't match our callback, ignoring");
        return;
      }

      console.log("[DEEP LINK] ✅ Callback URL matched! Processing...");

      try {
        const urlObj = new URL(event.url);
        const code = urlObj.searchParams.get("code");
        const error = urlObj.searchParams.get("error");

        if (error) {
          console.error("[DEEP LINK] ❌ Auth error from Keycloak:", urlObj.searchParams.get("error_description"));
          await Browser.close();
          return;
        }

        if (!code) {
          console.error("[DEEP LINK] ❌ No authorization code received");
          await Browser.close();
          return;
        }

        console.log("[DEEP LINK] ✅ Authorization code received:", code.substring(0, 10) + "...");

        const codeVerifier = localStorage.getItem('pkce_verifier');
        if (!codeVerifier) {
          console.error("[DEEP LINK] ❌ No code_verifier found in localStorage");
          await Browser.close();
          return;
        }

        console.log("[DEEP LINK] ✅ Code verifier found");
        console.log("[DEEP LINK] Starting token exchange...");

        // Get the AI URL from environment
        const aiUrl = import.meta.env.VITE_AI_URL;
        console.log("[DEEP LINK] AI URL from env:", aiUrl);

        // Parse the URL properly to get protocol and host
        let authBaseUrl: string;
        try {
          const url = new URL(aiUrl);
          authBaseUrl = `${url.protocol}//${url.host}`;
        } catch (e) {
          console.error("[DEEP LINK] Failed to parse VITE_AI_URL:", aiUrl, e);
          // Fallback to string replace if URL parsing fails
          authBaseUrl = aiUrl.replace('/ai', '');
        }

        console.log("[DEEP LINK] Auth base URL:", authBaseUrl);
        console.log("[DEEP LINK] Token exchange URL:", `${authBaseUrl}/auth/token-exchange`);

        const tokenResponse = await fetch(
          `${authBaseUrl}/auth/token-exchange`,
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

        console.log("[DEEP LINK] Token exchange response status:", tokenResponse.status);

        if (!tokenResponse.ok) {
          const err = await tokenResponse.text();
          console.error("[DEEP LINK] ❌ Token exchange failed:", err);
          throw new Error(`Proxy token error: ${tokenResponse.status} - ${err}`);
        }

        const tokens = await tokenResponse.json();
        console.log('[DEEP LINK] ✅ Token exchange successful!');
        console.log('[DEEP LINK] Response keys:', Object.keys(tokens));
        console.log('[DEEP LINK] Has access_token:', !!tokens.access_token);
        console.log('[DEEP LINK] Has refresh_token:', !!tokens.refresh_token);
        console.log('[DEEP LINK] Has id_token:', !!tokens.id_token);

        if (tokens.access_token) {
          console.log("[DEEP LINK] Setting tokens in keycloak instance...");

          keycloak.token = tokens.access_token;
          keycloak.refreshToken = tokens.refresh_token || null;
          keycloak.idToken = tokens.id_token || null;
          keycloak.authenticated = true;

          console.log("[DEEP LINK] ✅ Keycloak authenticated:", keycloak.authenticated);

          try {
            keycloak.tokenParsed = jwtDecode(tokens.access_token);
            console.log('[DEEP LINK] ✅ Decoded access token');
          } catch (e) {
            console.error('[DEEP LINK] ❌ JWT decode failed:', e);
          }

          // Also decode id_token which contains user claims (sub, email, preferred_username)
          if (tokens.id_token) {
            try {
              keycloak.idTokenParsed = jwtDecode(tokens.id_token);
              console.log('[DEEP LINK] ✅ Decoded id_token');
            } catch (e) {
              console.error('[DEEP LINK] ❌ id_token decode failed:', e);
            }
          }

          console.log("[DEEP LINK] Dispatching keycloak-auth-changed event");
          window.dispatchEvent(new Event("keycloak-auth-changed"));

          // Ensure event propagates
          setTimeout(() => {
            console.log("[DEEP LINK] Dispatching second keycloak-auth-changed event");
            window.dispatchEvent(new Event("keycloak-auth-changed"));
          }, 100);

          console.log("[DEEP LINK] ✅ Authentication complete!");
        } else {
          console.error("[DEEP LINK] ❌ No access_token in response");
        }

        localStorage.removeItem('pkce_verifier');
        console.log("[DEEP LINK] Cleaned up code_verifier");

      } catch (err) {
        console.error("[DEEP LINK] ❌ Token exchange failed with error:", err);
      } finally {
        console.log("[DEEP LINK] Closing browser...");
        await Browser.close();
        console.log("[DEEP LINK] ✅ Browser closed");
      }
    });

    console.log("[DEEP LINK] Listener registered for appUrlOpen events");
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