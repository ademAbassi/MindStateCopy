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

let tauriDeepLinkListenerRegistered = false;

const isTauriDesktop = () => {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).__TAURI_INTERNALS__);
};

const getAuthBaseUrl = () => {
  const aiUrl = import.meta.env.VITE_AI_URL as string;
  // Strip the /ai path to get the base URL (protocol + host)
  try {
    const url = new URL(aiUrl);
    return `${url.protocol}//${url.host}`;
  } catch (e) {
    console.error("Failed to parse VITE_AI_URL:", aiUrl, e);
    return aiUrl.replace('/ai', '');
  }
};

const getRedirectUri = () => {
  return (import.meta.env.VITE_DESKTOP_REDIRECT_URI as string) || 'mindstate://callback';
};

const getKeycloakBaseUrl = () => {
  return import.meta.env.VITE_KEYCLOAK_URL as string;
};

const normalizeDeepLinkUrl = (url: string): string => {
  return url.trim().replace(/^['\"]+|['\"]+$/g, '');
};

const applyTokens = (tokens: any) => {
  if (!tokens.access_token) return;

  console.info('[AUTH] Applying tokens from backend exchange/refresh');

  keycloak.token = tokens.access_token;
  keycloak.refreshToken = tokens.refresh_token || null;
  keycloak.idToken = tokens.id_token || null;
  keycloak.authenticated = true;

  try {
    keycloak.tokenParsed = jwtDecode(tokens.access_token);
  } catch (e) {
    console.error('JWT decode failed:', e);
  }

  // Also decode id_token which contains user claims (sub, email, preferred_username)
  if (tokens.id_token) {
    try {
      keycloak.idTokenParsed = jwtDecode(tokens.id_token);
      console.log('[AUTH] Decoded id_token');
    } catch (e) {
      console.error('[AUTH] id_token decode failed:', e);
    }
  }

  window.dispatchEvent(new Event('keycloak-auth-changed'));
  setTimeout(() => {
    window.dispatchEvent(new Event('keycloak-auth-changed'));
  }, 100);
};

const exchangeCodeForToken = async (code: string, redirectUri: string) => {
  console.info('[AUTH] exchangeCodeForToken called', {
    redirectUri,
    hasCode: !!code,
  });

  const codeVerifier = localStorage.getItem('pkce_verifier');
  if (!codeVerifier) {
    console.error('No code_verifier found');
    throw new Error('No code_verifier found in localStorage');
  }

  console.info('[AUTH] code_verifier found', {
    verifierLength: codeVerifier.length,
  });

  const authBaseUrl = getAuthBaseUrl();
  const tokenExchangeUrl = `${authBaseUrl}/auth/token-exchange`;
  console.info('[AUTH] token-exchange endpoint', tokenExchangeUrl);

  const requestBody = {
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
    client_id: keycloak.clientId || 'mindstate-ui'
  };

  console.log('[AUTH] Request body (sanitized)', {
    ...requestBody,
    code: code.substring(0, 10) + '...',
    code_verifier: requestBody.code_verifier.substring(0, 10) + '...'
  });

  try {
    const tokenResponse = await fetch(tokenExchangeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(requestBody),
    });

    console.log("[AUTH] Token exchange response status:", tokenResponse.status);
    console.log("[AUTH] Token exchange response headers:", Object.fromEntries(tokenResponse.headers.entries()));

    if (!tokenResponse.ok) {
      const errText = await tokenResponse.text();
      console.error('[AUTH] token-exchange failed', {
        status: tokenResponse.status,
        statusText: tokenResponse.statusText,
        body: errText.substring(0, 500), // Limit error body length
      });
      
      if (errText.includes('<!DOCTYPE') || errText.includes('<html')) {
        throw new Error(`Token exchange returned HTML (likely CORS issue). Status: ${tokenResponse.status}. Check that CORS is configured for mobile origins (capacitor://localhost, ionic://localhost)`);
      }
      
      throw new Error(`Proxy token error: ${tokenResponse.status} - ${errText.substring(0, 200)}`);
    }

    const contentType = tokenResponse.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      const text = await tokenResponse.text();
      console.error('[AUTH] Response is not JSON', { contentType, body: text.substring(0, 200) });
      throw new Error(`Expected JSON response but got: ${contentType}`);
    }

    console.info('[AUTH] token-exchange succeeded', { status: tokenResponse.status });
    const tokens = await tokenResponse.json();
    console.log('[AUTH] Response keys:', Object.keys(tokens));
    console.log('[AUTH] Has access_token:', !!tokens.access_token);
    console.log('[AUTH] Has refresh_token:', !!tokens.refresh_token);
    console.log('[AUTH] Has id_token:', !!tokens.id_token);

    if (!tokens.access_token) {
      console.error('[AUTH] No access_token in response', tokens);
      throw new Error('No access_token received from token exchange');
    }

    applyTokens(tokens);

    localStorage.removeItem('pkce_verifier');
    console.log("[AUTH] Cleaned up code_verifier");
    
  } catch (error: any) {
    console.error('[AUTH] Exception during token exchange:', error);
    
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      throw new Error('Network error: Unable to reach token exchange endpoint. Check CORS and network connectivity.');
    }
    
    throw error;
  }
};

/**
 * Setup the custom updateToken override to use backend proxy for token refresh.
 * This ensures all token refresh requests go through the backend proxy.
 */
const setupTokenRefreshProxy = () => {
  const authBaseUrl = getAuthBaseUrl();

  // Override updateToken to always use backend proxy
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

export const refreshAccessToken = async (): Promise<boolean> => {
  if (!keycloak.authenticated || !keycloak.refreshToken) {
    return false;
  }

  const authBaseUrl = getAuthBaseUrl();
  const refreshResponse = await fetch(`${authBaseUrl}/auth/token-refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      refresh_token: keycloak.refreshToken,
    }),
  });

  if (!refreshResponse.ok) {
    const err = await refreshResponse.text();
    throw new Error(`Refresh token error: ${refreshResponse.status} - ${err}`);
  }

  const tokens = await refreshResponse.json();
  if (!tokens.access_token) {
    return false;
  }

  applyTokens(tokens);
  return true;
};

const registerTauriDeepLinkListener = async () => {
  if (!isTauriDesktop() || tauriDeepLinkListenerRegistered) {
    return;
  }

  const { onOpenUrl, getCurrent } = await import('@tauri-apps/plugin-deep-link');
  const redirectUri = getRedirectUri();
  console.info('[AUTH] Registering Tauri deep-link listeners', { redirectUri });

  const handleCallbackUrl = async (callbackUrl: string) => {
    try {
      const normalizedUrl = normalizeDeepLinkUrl(callbackUrl);
      console.info('[AUTH] Handling callback URL', { callbackUrl: normalizedUrl });

      const urlObj = new URL(normalizedUrl);
      const code = urlObj.searchParams.get('code');
      const error = urlObj.searchParams.get('error');

      if (error) {
        console.error('Auth error from Keycloak:', urlObj.searchParams.get('error_description'));
        return;
      }

      if (!code) return;
      await exchangeCodeForToken(code, redirectUri);
    } catch (err) {
      console.error('Tauri callback handling failed:', err);
    }
  };

  const startupUrls = await getCurrent();
  console.info('[AUTH] getCurrent startup URLs', startupUrls || []);
  if (startupUrls?.length) {
    const startupCallback = startupUrls
      .map(normalizeDeepLinkUrl)
      .find((url) => url.startsWith(redirectUri));
    if (startupCallback) {
      await handleCallbackUrl(startupCallback);
    }
  }

  await onOpenUrl(async (urls) => {
    console.info('[AUTH] onOpenUrl event URLs', urls);
    const callbackUrl = urls
      .map(normalizeDeepLinkUrl)
      .find((url) => url.startsWith(redirectUri));
    if (!callbackUrl) return;

    await handleCallbackUrl(callbackUrl);
  });

  tauriDeepLinkListenerRegistered = true;
};

export const initKeycloak = async () => {
  const isNative = Capacitor.isNativePlatform();
  const isDesktop = isTauriDesktop();

  // Setup the token refresh proxy BEFORE init
  setupTokenRefreshProxy();

  await keycloak.init({
    onLoad: isNative || isDesktop ? undefined : "login-required",
    checkLoginIframe: false,
    pkceMethod: "S256",
  });

  if (isDesktop) {
    await registerTauriDeepLinkListener();
  }

  if (isNative) {
    App.addListener("appUrlOpen", async (event) => {
      console.log("[DEEP LINK] appUrlOpen event received");
      console.log("[DEEP LINK] Event URL:", event.url);

      const redirectUri = getRedirectUri();

      if (!event.url.startsWith(redirectUri)) {
        console.log("[DEEP LINK] URL doesn't match our callback, ignoring");
        return;
      }

      console.log("[DEEP LINK] ✅ Callback URL matched! Processing...");

      const urlObj = new URL(event.url);
      const code = urlObj.searchParams.get("code");
      const error = urlObj.searchParams.get("error");

      if (error) {
        console.error("Auth error from Keycloak:", urlObj.searchParams.get("error_description"));
        await Browser.close();
        return;
      }

      if (!code) {
        console.error("[DEEP LINK] ❌ No authorization code received");
        await Browser.close();
        return;
      }

      console.log("[DEEP LINK] ✅ Authorization code received:", code.substring(0, 10) + "...");

      try {
        await exchangeCodeForToken(code, redirectUri);
      } catch (err) {
        console.error("Token exchange failed:", err);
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
  const isDesktop = isTauriDesktop();

  if (isNative || isDesktop) {
    const codeVerifier = CryptoJS.lib.WordArray.random(32).toString(CryptoJS.enc.Base64url);
    const codeChallenge = CryptoJS.SHA256(codeVerifier)
      .toString(CryptoJS.enc.Base64url)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const state = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
    const nonce = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);

    const baseUrl = isNative ? (getKeycloakBaseUrl() || 'http://10.0.2.2:8080') : getKeycloakBaseUrl();
    const realm = keycloak.realm;
    const clientId = keycloak.clientId;
    const redirectUri = getRedirectUri();

    const loginUrl = `${baseUrl}/realms/${realm}/protocol/openid-connect/auth` +
      `?client_id=${encodeURIComponent(clientId!)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code` +
      `&scope=openid` +
      `&state=${encodeURIComponent(state)}` +
      `&nonce=${encodeURIComponent(nonce)}` +
      `&code_challenge_method=S256` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}`;

    console.log('Opening PKCE login URL:', loginUrl);
    console.log('Verifier (save for exchange):', codeVerifier);

    localStorage.setItem('pkce_verifier', codeVerifier);

    if (isNative) {
      await Browser.open({ url: loginUrl, windowName: '_blank' });
      return;
    }

    if (isDesktop) {
      const { open } = await import('@tauri-apps/plugin-shell');
      await open(loginUrl);
      return;
    }
  } else {
    await keycloak.login();
  }
};

export default keycloak;