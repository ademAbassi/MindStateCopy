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
  const configured = import.meta.env.VITE_AI_URL as string;
  return configured.replace(/\/?ai\/?$/, '');
};

const getRedirectUri = () => {
  return (import.meta.env.VITE_DESKTOP_REDIRECT_URI as string) || 'mindstate://callback';
};

const getKeycloakBaseUrl = () => {
  return import.meta.env.VITE_KEYCLOAK_URL as string;
};

const normalizeDeepLinkUrl = (url: string): string => {
  return url.trim().replace(/^['"]+|['"]+$/g, '');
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

  window.dispatchEvent(new Event('keycloak-auth-changed'));
  setTimeout(() => {
    window.dispatchEvent(new Event('keycloak-auth-changed'));
  }, 0);
};

const exchangeCodeForToken = async (code: string, redirectUri: string) => {
  console.info('[AUTH] exchangeCodeForToken called', {
    redirectUri,
    hasCode: !!code,
  });

  const codeVerifier = localStorage.getItem('pkce_verifier');
  if (!codeVerifier) {
    console.error('No code_verifier found');
    return;
  }

  console.info('[AUTH] code_verifier found', {
    verifierLength: codeVerifier.length,
  });

  const authBaseUrl = getAuthBaseUrl();
  console.info('[AUTH] token-exchange endpoint', `${authBaseUrl}/auth/token-exchange`);

  const tokenResponse = await fetch(`${authBaseUrl}/auth/token-exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenResponse.ok) {
    const err = await tokenResponse.text();
    console.error('[AUTH] token-exchange failed', {
      status: tokenResponse.status,
      body: err,
    });
    throw new Error(`Proxy token error: ${tokenResponse.status} - ${err}`);
  }

  console.info('[AUTH] token-exchange succeeded', { status: tokenResponse.status });
  const tokens = await tokenResponse.json();
  applyTokens(tokens);

  localStorage.removeItem('pkce_verifier');
};

export const refreshAccessToken = async (): Promise<boolean> => {
  if (!keycloak.authenticated || !keycloak.refreshToken) {
    return false;
  }

  const authBaseUrl = getAuthBaseUrl();
  const refreshResponse = await fetch(`${authBaseUrl}/auth/refresh-token`, {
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
      const redirectUri = getRedirectUri();
      if (!event.url.startsWith(redirectUri)) return;

      const urlObj = new URL(event.url);
      const code = urlObj.searchParams.get("code");
      const error = urlObj.searchParams.get("error");

      if (error) {
        console.error("Auth error from Keycloak:", urlObj.searchParams.get("error_description"));
        return;
      }

      if (!code) return;

      try {
        await exchangeCodeForToken(code, redirectUri);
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

    const baseUrl = isNative ? 'http://10.0.2.2:8080' : getKeycloakBaseUrl();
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