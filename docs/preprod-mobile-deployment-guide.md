# MindState AI - Preprod Mobile/Desktop Deployment Guide

> Step-by-step guide to deploy the mobile and desktop application on the preprod Kubernetes server.
> Branch: `Mobile-Desktop-Preprod`

---

## Table of Contents

1. [What Changed (Code Modifications)](#1-what-changed-code-modifications)
2. [Keycloak Admin Console Changes (Manual)](#2-keycloak-admin-console-changes-manual)
3. [Docker Image Build Commands](#3-docker-image-build-commands)
4. [Preprod Server Deployment Commands](#4-preprod-server-deployment-commands)
5. [Verification Checklist](#5-verification-checklist)
6. [Architecture Reference](#6-architecture-reference)
7. [Troubleshooting](#7-troubleshooting)

---

## 1. What Changed (Code Modifications)

All changes are on the `Mobile-Desktop-Preprod` branch. The `Mobile-Desktop` branch is **untouched**.

### Summary

The core problem: mobile (Capacitor/Android) and desktop (Tauri) apps had hardcoded `http://10.0.2.2:8080` (Android emulator localhost) and `http://localhost:8000` URLs. These don't work on a real device connecting to the preprod server.

**Fix strategy:** Use environment variables (`VITE_KEYCLOAK_URL`, `VITE_AI_URL`) for all platforms. The env vars are baked into the Docker image at build time via Dockerfile build ARGs. The hardcoded `10.0.2.2` values are kept as **fallbacks** only when the env var is not set (local dev with Android emulator).

### Files Modified

#### 1.1 `ui/.env`

| Variable | Before (localhost) | After (preprod) |
|----------|-------------------|-----------------|
| `VITE_AI_URL` | `http://10.0.2.2:8000/ai` | `https://ai.preprodmindstate.cloud/ai` |
| `VITE_KEYCLOAK_URL` | `http://localhost:8080` | `https://auth.preprodmindstate.cloud` |
| `VITE_KEYCLOAK_CLIENT_ID` | `mindstate-ai` | `mindstate-ui` |

> **Why `mindstate-ui`?** The preprod Keycloak realm has two clients:
> - `mindstate-ui` -- public client for frontend (browser, mobile, desktop). Supports PKCE login flow.
> - `mindstate-preprod` -- confidential client for the AI backend (server-to-server). Has a secret, no login flow.
>
> The UI/mobile/desktop app **must** use the public client `mindstate-ui`.

#### 1.2 `ui/src/auth/keycloak-singleton.ts.ts` (line 10-12)

```typescript
// Before:
url: isNative
  ? 'http://10.0.2.2:8080'
  : import.meta.env.VITE_KEYCLOAK_URL,

// After:
url: isNative
  ? (import.meta.env.VITE_KEYCLOAK_URL || 'http://10.0.2.2:8080')
  : import.meta.env.VITE_KEYCLOAK_URL,
```

**Behavior:**
- **Preprod build** (env var set to `https://auth.preprodmindstate.cloud`): Both native and web use the preprod Keycloak URL.
- **Local dev** (env var not set): Native falls back to `http://10.0.2.2:8080` (Android emulator).

#### 1.3 `ui/src/auth/keycloak-mobile.ts` (line 243)

```typescript
// Before:
const baseUrl = isNative ? 'http://10.0.2.2:8080' : getKeycloakBaseUrl();

// After:
const baseUrl = isNative ? (getKeycloakBaseUrl() || 'http://10.0.2.2:8080') : getKeycloakBaseUrl();
```

Same pattern: env var first, fallback to emulator URL.

#### 1.4 `ui/src/api/client/apiClient.ts` (lines 7-9)

```typescript
// Before:
const baseURL = isNative
  ? 'http://10.0.2.2:8000/ai'
  : import.meta.env.VITE_AI_URL || 'http://localhost:8000/ai';

// After:
const baseURL = isNative
  ? (import.meta.env.VITE_AI_URL || 'http://10.0.2.2:8000/ai')
  : import.meta.env.VITE_AI_URL || 'http://localhost:8000/ai';
```

#### 1.5 `ai/src/main.py` (CORS origins, lines 79-94)

Added two preprod origins to the CORS allow list:

```python
# Preprod origins
"https://ai.preprodmindstate.cloud",
"https://app.mindstate.cloud",       # Capacitor Android WebView origin
```

> **Why `https://app.mindstate.cloud`?** This is the `Origin` header sent by the Android WebView
> when running as a Capacitor app (configured in `ui/capacitor.config.ts` with
> `androidScheme: 'https'` and `hostname: 'app.mindstate.cloud'`).
> Without this, the AI backend rejects API requests from the mobile app with CORS errors.

---

## 2. Keycloak Admin Console Changes (Manual)

Go to **https://keycloak.preprodmindstate.cloud** and log in as admin.

Navigate to: **Realm: mindstate** > **Clients** > **mindstate-ui** > **Settings**

### 2.1 Valid Redirect URIs

Add this entry (keep the existing `https://ai.preprodmindstate.cloud/*`):

```
mindstate://callback
```

The final list should be:
```
https://ai.preprodmindstate.cloud/*
mindstate://callback
```

> **Why?** When the mobile/desktop app opens the Keycloak login page in an external browser,
> after successful login Keycloak redirects to `mindstate://callback?code=...`.
> The app intercepts this deep-link and exchanges the authorization code for tokens.
> Without this redirect URI registered, Keycloak returns "Invalid redirect_uri".

### 2.2 Web Origins

Add this entry (keep the existing `https://ai.preprodmindstate.cloud`):

```
https://app.mindstate.cloud
```

The final list should be:
```
https://ai.preprodmindstate.cloud
https://app.mindstate.cloud
```

> **Why?** The Capacitor Android WebView sends `Origin: https://app.mindstate.cloud` in its
> HTTP requests. Keycloak must include this origin in CORS response headers, otherwise
> the browser/WebView blocks the token endpoint calls.

### 2.3 Save

Click **Save** at the bottom of the page.

---

## 3. Docker Image Build Commands

Run these from the repository root on the `Mobile-Desktop-Preprod` branch.

### 3.1 Login to GHCR

```bash
echo $GHCR_TOKEN | docker login ghcr.io -u <your-github-username> --password-stdin
```

### 3.2 Build UI Image (Frontend)

```bash
docker build -t ghcr.io/mindstateai/ui-preprod:preprod \
  --build-arg VITE_KEYCLOAK_URL=https://auth.preprodmindstate.cloud \
  --build-arg VITE_KEYCLOAK_REALM=mindstate \
  --build-arg VITE_KEYCLOAK_CLIENT_ID=mindstate-ui \
  --build-arg VITE_AI_URL=https://ai.preprodmindstate.cloud/ai \
  --build-arg VITE_OCR_MOCK_MODE=false \
  ./ui
```

> **Important:** The `--build-arg` values override the defaults in the Dockerfile and the `.env` file.
> These values get baked into the JavaScript bundle at build time by Vite.

### 3.3 Push UI Image

```bash
docker push ghcr.io/mindstateai/ui-preprod:preprod
```

### 3.4 Build AI Image (Backend)

```bash
docker build -t ghcr.io/mindstateai/ai-preprod:preprod \
  -f ./ai/Dockerfile .
```

### 3.5 Push AI Image

```bash
docker push ghcr.io/mindstateai/ai-preprod:preprod
```

### 3.6 (Optional) Build API Image

```bash
docker build -t azizbencheikh/preprod-api:latest ./api
docker push azizbencheikh/preprod-api:latest
```

### 3.7 Alternative: Use GitHub Actions

Instead of building locally, trigger the CI/CD pipeline:

1. Go to GitHub > Actions > **"Build & Deploy to Preprod"**
2. Click **Run workflow**
3. Select branch: `Mobile-Desktop-Preprod`
4. Set deploy: `true`

The workflow builds both UI and AI images with the correct build ARGs and deploys them automatically.

---

## 4. Preprod Server Deployment Commands

SSH into the preprod server or ensure your local `kubectl` is configured with the preprod kubeconfig.

### 4.1 Verify Cluster Access

```bash
export KUBECONFIG=~/.kube/config
kubectl get nodes
kubectl get pods -n mindstate-preprod
```

### 4.2 Option A: Rolling Update (Recommended - Fastest)

If the images are already pushed to GHCR:

```bash
# Restart UI deployment (re-pulls the :preprod tag)
kubectl -n mindstate-preprod rollout restart deployment/ui-preprod

# Restart AI deployment (re-pulls the :preprod tag)
kubectl -n mindstate-preprod rollout restart deployment/ai-preprod

# Wait for rollouts to complete
kubectl -n mindstate-preprod rollout status deployment/ui-preprod --timeout=300s
kubectl -n mindstate-preprod rollout status deployment/ai-preprod --timeout=300s
```

### 4.3 Option B: Set Specific Image Tag

If you built with a specific tag (e.g., `preprod-abc1234`):

```bash
# Update UI image
kubectl -n mindstate-preprod set image deployment/ui-preprod \
  ui-preprod=ghcr.io/mindstateai/ui-preprod:preprod-abc1234

# Update AI image
kubectl -n mindstate-preprod set image deployment/ai-preprod \
  ai-preprod=ghcr.io/mindstateai/ai-preprod:preprod-abc1234

# Wait for rollouts
kubectl -n mindstate-preprod rollout status deployment/ui-preprod --timeout=300s
kubectl -n mindstate-preprod rollout status deployment/ai-preprod --timeout=300s
```

### 4.4 Option C: Full Helm Upgrade (All Services)

If you need to update the entire stack (Keycloak, PostgreSQL, MinIO, etc.):

```bash
cd infra/preprod/preprod-charts

# Update Helm dependencies
helm dependency update .

# Dry-run first
helm upgrade mindstate-preprod . \
  --namespace mindstate-preprod \
  --dry-run --debug 2>&1 | head -100

# Deploy
helm upgrade mindstate-preprod . \
  --namespace mindstate-preprod \
  --wait --timeout 10m
```

### 4.5 Restart Keycloak (If You Changed Redirect URIs via Admin Console)

Usually not needed since admin console changes are immediate, but if Keycloak is misbehaving:

```bash
kubectl -n mindstate-preprod rollout restart deployment/keycloak
kubectl -n mindstate-preprod rollout status deployment/keycloak --timeout=300s
```

---

## 5. Verification Checklist

Run these commands after deployment to verify everything is working:

### 5.1 All Pods Running

```bash
kubectl get pods -n mindstate-preprod
```

Expected: All pods in `Running` state with `1/1` or `2/2` ready.

### 5.2 Keycloak OIDC Discovery

```bash
curl -s https://auth.preprodmindstate.cloud/realms/mindstate/.well-known/openid-configuration | jq '.authorization_endpoint, .token_endpoint, .issuer'
```

Expected:
```
"https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth"
"https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/token"
"https://auth.preprodmindstate.cloud/realms/mindstate"
```

### 5.3 UI Serving

```bash
curl -s -o /dev/null -w "%{http_code}" https://ai.preprodmindstate.cloud/
```

Expected: `200`

### 5.4 AI Health

```bash
curl -s https://ai.preprodmindstate.cloud/ai/api/health
```

### 5.5 Web Login Redirect Test

```bash
curl -s -o /dev/null -w "%{http_code}" \
  "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth?client_id=mindstate-ui&redirect_uri=https%3A%2F%2Fai.preprodmindstate.cloud%2F&response_type=code&scope=openid"
```

Expected: `200` (returns the login page)

### 5.6 Mobile Redirect URI Test

```bash
curl -s -o /dev/null -w "%{http_code}" \
  "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth?client_id=mindstate-ui&redirect_uri=mindstate%3A%2F%2Fcallback&response_type=code&scope=openid"
```

Expected: `200` (returns the login page, NOT a 400 error)

> If this returns `400`, the `mindstate://callback` redirect URI has not been added to the
> Keycloak `mindstate-ui` client. See [Section 2](#2-keycloak-admin-console-changes-manual).

### 5.7 Check Logs for Errors

```bash
# UI logs
kubectl -n mindstate-preprod logs deployment/ui-preprod --tail=50

# AI logs
kubectl -n mindstate-preprod logs deployment/ai-preprod --tail=50

# Keycloak logs
kubectl -n mindstate-preprod logs deployment/keycloak --tail=50
```

---

## 6. Architecture Reference

### Auth Flow: Mobile/Desktop on Preprod

```
1. App opens                    (Capacitor WebView / Tauri Window)
         |
2. keycloak-singleton.ts        reads VITE_KEYCLOAK_URL = https://auth.preprodmindstate.cloud
         |
3. keycloak.init()              checks if already authenticated
         |                      (onLoad: undefined for native, "login-required" for web)
         |
4. login() called               (keycloak-mobile.ts)
         |
5. Generate PKCE                code_verifier + code_challenge
         |
6. Open browser                 https://auth.preprodmindstate.cloud/realms/mindstate/...
         |                      &redirect_uri=mindstate://callback
         |                      &code_challenge=...
         |
7. User logs in                 (Keycloak login page / Microsoft SSO)
         |
8. Keycloak redirects           mindstate://callback?code=AUTH_CODE&state=...
         |
9. App intercepts deep-link     (Capacitor appUrlOpen / Tauri onOpenUrl)
         |
10. exchangeCodeForToken()      POST https://ai.preprodmindstate.cloud/auth/token-exchange
         |                      body: { code, code_verifier, redirect_uri }
         |
11. AI backend proxies          POST https://auth.preprodmindstate.cloud/realms/mindstate/
         |                           protocol/openid-connect/token
         |
12. Tokens returned             access_token, refresh_token, id_token
         |
13. applyTokens()               Sets keycloak.token, keycloak.authenticated = true
         |
14. App is authenticated        API calls include Bearer token
```

### Service Routing (Envoy Gateway)

```
ai.preprodmindstate.cloud
  /ai/*    -->  ai-preprod:8000     (FastAPI)
  /api/*   -->  api:3000            (NestJS)
  /auth/*  -->  ai-preprod:8000     (token-exchange proxy, no /ai prefix)
  /*       -->  ui-preprod:80       (React SPA)

auth.preprodmindstate.cloud
  /*       -->  keycloak:8080       (Keycloak auth endpoints)

keycloak.preprodmindstate.cloud
  /*       -->  keycloak:8080       (Keycloak admin console)
```

### Environment Variables Flow

```
ui/.env                          (development defaults)
  |
  v
ui/Dockerfile ARG                (build-time overrides, line 8-14)
  |
  v
Vite build                       (bakes VITE_* into JavaScript bundle)
  |
  v
Docker image                     (static files served by nginx)
  |
  v
K8s Deployment                   (ui-env secret provides NGINX_FRONTEND_URL)
  |
  v
Envoy Gateway                    (TLS termination, routing)
```

---

## 7. Troubleshooting

### "Invalid redirect_uri" on mobile login

**Cause:** `mindstate://callback` not registered in Keycloak.
**Fix:** Add `mindstate://callback` to **Valid Redirect URIs** in Keycloak admin console for the `mindstate-ui` client. See [Section 2.1](#21-valid-redirect-uris).

### CORS error from mobile app

**Cause:** The Capacitor Android WebView sends `Origin: https://app.mindstate.cloud` which is not in the AI backend's CORS list or Keycloak's Web Origins.
**Fix:**
1. Verify `ai/src/main.py` includes `https://app.mindstate.cloud` in the origins list.
2. Verify Keycloak `mindstate-ui` client has `https://app.mindstate.cloud` in Web Origins.

### Token exchange fails (401/500 from /auth/token-exchange)

**Cause:** The AI backend's `KEYCLOAK_URL` env var doesn't point to the correct Keycloak server, or `KEYCLOAK_UI_CLIENT_ID` doesn't match.
**Fix:** Check the AI secret:
```bash
kubectl -n mindstate-preprod get secret ai-secret -o jsonpath='{.data.KEYCLOAK_URL}' | base64 -d
# Should print: https://auth.preprodmindstate.cloud
```

### Keycloak returns HTTP URLs instead of HTTPS

**Cause:** Keycloak doesn't know it's behind a TLS-terminating proxy.
**Fix:** Verify these env vars on the Keycloak deployment:
```bash
kubectl -n mindstate-preprod get deployment keycloak -o jsonpath='{.spec.template.spec.containers[0].env}' | jq .
```
Must include `KC_PROXY_HEADERS=xforwarded` and `KC_HOSTNAME_URL=https://auth.preprodmindstate.cloud`.

### Rollback

```bash
# Rollback UI to previous version
kubectl -n mindstate-preprod rollout undo deployment/ui-preprod

# Rollback AI to previous version
kubectl -n mindstate-preprod rollout undo deployment/ai-preprod

# Verify
kubectl -n mindstate-preprod rollout status deployment/ui-preprod
kubectl -n mindstate-preprod rollout status deployment/ai-preprod
```
