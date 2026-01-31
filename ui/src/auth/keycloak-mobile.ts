import Keycloak from "keycloak-js";
import { Browser } from '@capacitor/browser';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import CryptoJS from 'crypto-js';

const isNative = Capacitor.isNativePlatform();
const keycloak = new Keycloak({
  url: isNative 
    ? 'http://10.0.2.2:8080'          // emulator → host machine
    : import.meta.env.VITE_KEYCLOAK_URL,  // web = http://localhost:8080
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
});

export const initKeycloak = async () => {
  const isNative = Capacitor.isNativePlatform();

  await keycloak.init({
    onLoad: isNative ? undefined : "login-required",
    checkLoginIframe: false,
    pkceMethod: "S256",
  });

  if (isNative) {
    App.addListener("appUrlOpen", async (event) => {
  if (!event.url.startsWith("mindstate://callback")) return;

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
    const tokenResponse = await fetch(
  `${keycloak.authServerUrl}/realms/${keycloak.realm}/protocol/openid-connect/token`,   // ← added slash after authServerUrl
  {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: keycloak.clientId!,
      code,
      redirect_uri: "mindstate://callback",
      code_verifier: codeVerifier,
    }),
  }
);
        
        const tokens = await tokenResponse.json();

        if (tokens.access_token) {
          keycloak.token = tokens.access_token;
          keycloak.refreshToken = tokens.refresh_token || null;
          keycloak.idToken = tokens.id_token || null;
          keycloak.authenticated = true;

          // Decode token (internal method)
          if (tokens.access_token) {
            keycloak.tokenParsed = (keycloak as any).decodeToken(tokens.access_token);
          }

          // Notify KeycloakProvider
          window.dispatchEvent(new Event("keycloak-auth-changed"));
        }
        localStorage.removeItem('pkce_verifier');
      } catch (err) {
        console.error("Token exchange failed:", err);
      } finally {
        Browser.close(); // close system browser
      }
    });
  }

  return keycloak;
};

// export const login = async () => {
//   const isNative = Capacitor.isNativePlatform();

//   if (isNative) {
//     const loginUrl = await keycloak.createLoginUrl({
//       redirectUri: "mindstate://callback",
//     });
//     await Browser.open({ url: loginUrl, windowName: "_system" });
//   } else {
//     await keycloak.login();
//   }
// };

export const login = async () => {
  const isNative = Capacitor.isNativePlatform();

  if (isNative) {
    // Generate code_verifier (43-128 chars, high entropy)
    const codeVerifier = CryptoJS.lib.WordArray.random(32).toString(CryptoJS.enc.Base64url);

    // Compute code_challenge = base64url(SHA256(codeVerifier))
    const codeChallenge = CryptoJS.SHA256(codeVerifier)
      .toString(CryptoJS.enc.Base64url)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const state = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
    const nonce = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);

    const baseUrl = 'http://10.0.2.2:8080';
    const realm = keycloak.realm;
    const clientId = keycloak.clientId;
    const redirectUri = 'mindstate://callback';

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

    // Store verifier temporarily (e.g. localStorage or global variable)
    localStorage.setItem('pkce_verifier', codeVerifier);

    await Browser.open({ url: loginUrl, windowName: '_blank' });
  } else {
    await keycloak.login();
  }
};

export default keycloak;