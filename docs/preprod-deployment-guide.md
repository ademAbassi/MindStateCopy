# MindState AI - Preprod Deployment Guide

> Complete deployment commands and Keycloak redirect fix for the preprod environment on Hetzner Kubernetes.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Prerequisites](#prerequisites)
3. [Step-by-Step Deployment Commands](#step-by-step-deployment-commands)
4. [Keycloak Redirect Problem - Diagnosis & Fix](#keycloak-redirect-problem---diagnosis--fix)
5. [Verification & Troubleshooting](#verification--troubleshooting)
6. [Rollback Procedure](#rollback-procedure)

---

## Architecture Overview

```
                          Internet
                             |
                     [Hetzner Server / MetalLB]
                             |
                   [Envoy Gateway (port 443/80)]
                             |
        +--------------------+--------------------+--------------------+
        |                    |                    |                    |
  ai.preprodmindstate   auth.preprodmindstate  s3.preprodmindstate  keycloak.preprodmindstate
  trial.preprodmindstate     .cloud               .cloud               .cloud
        .cloud               |                    |                    |
        |               [Keycloak:8080]      [MinIO:9000/9001]   [Keycloak Admin]
   +----|----+
   |    |    |
[UI:80] [AI:8000] [API:3000]
        |
   [PostgreSQL:5432]  [Qdrant:6333]
```

**Namespace:** `mindstate-preprod`
**Helm chart:** `infra/preprod/preprod-charts/` (umbrella chart)
**Gateway:** Envoy Gateway (gateway.envoyproxy.io)
**TLS:** cert-manager + Let's Encrypt via Cloudflare DNS-01

### Services Matrix

| Service    | Image                                  | Port | Hostname                           |
|------------|----------------------------------------|------|------------------------------------|
| UI         | `ghcr.io/mindstateai/ui-preprod`       | 80   | `ai.preprodmindstate.cloud`        |
| UI (trial) | same                                   | 80   | `trial.preprodmindstate.cloud`     |
| AI         | `ghcr.io/mindstateai/ai-preprod`       | 8000 | `ai.preprodmindstate.cloud/ai/`    |
| API        | `azizbencheikh/preprod-api`            | 3000 | `ai.preprodmindstate.cloud/api/`   |
| Keycloak   | `quay.io/keycloak/keycloak:latest`     | 8080 | `auth.preprodmindstate.cloud`      |
| Keycloak   | same                                   | 8080 | `keycloak.preprodmindstate.cloud`  |
| PostgreSQL | `postgres:16`                          | 5432 | internal                           |
| Qdrant     | `qdrant/qdrant:latest`                 | 6333 | internal                           |
| MinIO      | custom                                 | 9000 | `s3.preprodmindstate.cloud`        |
| MinIO UI   | same                                   | 9001 | `minio.preprodmindstate.cloud`     |

---

## Prerequisites

Before running deployment commands on the preprod server, ensure:

```bash
# 1. kubectl is installed and configured
kubectl version --client

# 2. Helm 3 is installed
helm version

# 3. You have access to the preprod kubeconfig
export KUBECONFIG=~/.kube/config
# OR copy preprod kubeconfig:
# echo "$PREPROD_KUBECONFIG" > ~/.kube/config && chmod 600 ~/.kube/config

# 4. Verify cluster connectivity
kubectl cluster-info
kubectl get nodes

# 5. Ensure Envoy Gateway is installed
kubectl get gatewayclass envoy
# If missing, install:
helm install eg oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system --create-namespace

# 6. Ensure cert-manager is installed
kubectl get pods -n cert-manager
# If missing, install:
helm repo add jetstack https://charts.jetstack.io
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager --create-namespace \
  --set crds.enabled=true

# 7. Ensure MetalLB is installed (Hetzner bare-metal)
kubectl get pods -n metallb-system
```

---

## Step-by-Step Deployment Commands

### Phase 1: Create Namespace and Base Secrets

```bash
# 1. Create the preprod namespace
kubectl apply -f infra/preprod/namespace.yaml

# Verify
kubectl get ns mindstate-preprod
```

```bash
# 2. Apply image pull secrets (GHCR + Docker Hub)
kubectl apply -f infra/preprod/ghcr-creds-secret-preprod.yaml
kubectl apply -f infra/preprod/docker-hub-creds-secret.yaml

# Verify
kubectl get secrets -n mindstate-preprod
```

### Phase 2: Deploy with Helm (Full Stack)

```bash
# 3. Navigate to the umbrella chart directory
cd infra/preprod/preprod-charts

# 4. Update Helm dependencies (pulls all sub-charts)
helm dependency update .

# 5. Dry-run first to validate templates
helm install mindstate-preprod . \
  --namespace mindstate-preprod \
  --dry-run --debug 2>&1 | head -100

# 6. Deploy the full stack
helm install mindstate-preprod . \
  --namespace mindstate-preprod \
  --wait --timeout 10m

# OR if already installed, upgrade:
helm upgrade mindstate-preprod . \
  --namespace mindstate-preprod \
  --wait --timeout 10m
```

### Phase 3: Verify All Pods Are Running

```bash
# 7. Watch pods come up
kubectl get pods -n mindstate-preprod -w

# 8. Check all deployments
kubectl get deployments -n mindstate-preprod

# Expected output:
# NAME           READY   UP-TO-DATE   AVAILABLE
# ai-preprod     1/1     1            1
# ui-preprod     1/1     1            1
# api            2/2     2            2
# keycloak       1/1     1            1
# postgres       1/1     1            1
# qdrant         1/1     1            1
# minio          1/1     1            1
```

### Phase 4: Verify Gateway & Routes

```bash
# 9. Check the Envoy Gateway is programmed
kubectl get gateway -n mindstate-preprod
kubectl get httproutes -n mindstate-preprod

# 10. Check TLS certificates are issued
kubectl get certificates -n mindstate-preprod
kubectl get certificaterequests -n mindstate-preprod

# 11. Check the Gateway listeners are ready
kubectl describe gateway mindstate-gateway -n mindstate-preprod
```

### Phase 5: Deploy Only UI or AI (Rolling Update)

If you only need to update the UI or AI image (most common):

```bash
# Update UI image to a specific tag
kubectl -n mindstate-preprod set image deployment/ui-preprod \
  ui-preprod=ghcr.io/mindstateai/ui-preprod:preprod-<SHA>

# Update AI image to a specific tag
kubectl -n mindstate-preprod set image deployment/ai-preprod \
  ai-preprod=ghcr.io/mindstateai/ai-preprod:preprod-<SHA>

# Wait for rollout
kubectl -n mindstate-preprod rollout status deployment/ui-preprod --timeout=300s
kubectl -n mindstate-preprod rollout status deployment/ai-preprod --timeout=300s
```

Or force a re-pull of the `preprod` tag (when using `imagePullPolicy: Always`):

```bash
# Restart UI pods (re-pulls image)
kubectl -n mindstate-preprod rollout restart deployment/ui-preprod

# Restart AI pods
kubectl -n mindstate-preprod rollout restart deployment/ai-preprod

# Watch rollout
kubectl -n mindstate-preprod rollout status deployment/ui-preprod
kubectl -n mindstate-preprod rollout status deployment/ai-preprod
```

### Phase 6: Build & Push Images Manually (If Not Using GitHub Actions)

```bash
# Login to GHCR
echo $GHCR_TOKEN | docker login ghcr.io -u <username> --password-stdin

# Build UI with correct build args for preprod
docker build -t ghcr.io/mindstateai/ui-preprod:preprod \
  --build-arg VITE_KEYCLOAK_URL=https://auth.preprodmindstate.cloud \
  --build-arg VITE_KEYCLOAK_REALM=mindstate \
  --build-arg VITE_KEYCLOAK_CLIENT_ID=mindstate-ui \
  --build-arg VITE_AI_URL=https://ai.preprodmindstate.cloud/ai \
  --build-arg VITE_OCR_MOCK_MODE=false \
  ./ui

# Push UI
docker push ghcr.io/mindstateai/ui-preprod:preprod

# Build AI
docker build -t ghcr.io/mindstateai/ai-preprod:preprod \
  -f ./ai/Dockerfile .

# Push AI
docker push ghcr.io/mindstateai/ai-preprod:preprod

# Build API (Docker Hub)
docker build -t azizbencheikh/preprod-api:latest ./api
docker push azizbencheikh/preprod-api:latest
```

### Phase 7: Individual Sub-Chart Operations

```bash
# Deploy/update only Keycloak
helm upgrade mindstate-preprod . \
  --namespace mindstate-preprod \
  --set preprod-Keycloack.image.tag=latest \
  --wait

# Restart only Keycloak
kubectl -n mindstate-preprod rollout restart deployment/keycloak

# Deploy/update only PostgreSQL
kubectl apply -f infra/preprod/preprod-charts/preprod-postgres/postgres-secret.yaml
kubectl -n mindstate-preprod rollout restart deployment/postgres

# Check Keycloak logs (useful for debugging redirect issues)
kubectl -n mindstate-preprod logs deployment/keycloak -f --tail=100

# Check UI logs
kubectl -n mindstate-preprod logs deployment/ui-preprod -f --tail=100

# Check AI logs
kubectl -n mindstate-preprod logs deployment/ai-preprod -f --tail=100
```

---

## Keycloak Redirect Problem - Diagnosis & Fix

### Problem Description

After login on the web, mobile (Capacitor), or desktop (Tauri), Keycloak either:
- Returns an "Invalid redirect_uri" error
- Redirects to the wrong URL (HTTP instead of HTTPS, or wrong hostname)
- Loops infinitely between the app and the login page

### Root Causes Identified

#### Issue 1: Missing Mobile/Desktop Redirect URIs in Realm Config

**File:** `infra/preprod/preprod-charts/preprod-Keycloack/files/realm-mindstate.json`

The `mindstate-ui` client only has web redirect URIs:
```json
"redirectUris": ["https://ai.preprodmindstate.cloud/*"]
```

But the mobile app (`keycloak-mobile.ts:243-246`) uses:
- **Mobile (Capacitor):** `mindstate://callback`
- **Desktop (Tauri):** `mindstate://callback` (from `VITE_DESKTOP_REDIRECT_URI`)

These are **not registered** in Keycloak, causing "Invalid redirect_uri" errors.

**Fix:** Add mobile/desktop redirect URIs to both clients in `realm-mindstate.json`:

```json
"redirectUris": [
  "https://ai.preprodmindstate.cloud/*",
  "mindstate://callback",
  "http://localhost:*"
]
```

#### Issue 2: Deprecated `KC_PROXY=edge` Conflicts with `KC_PROXY_HEADERS`

**File:** `infra/preprod/preprod-charts/preprod-Keycloack/values.yaml`

The values contain both:
```yaml
- name: KC_PROXY
  value: "edge"
- name: KC_PROXY_HEADERS
  value: "xforwarded"
```

In Keycloak 24+, `KC_PROXY` is deprecated. Having both set causes Keycloak to misinterpret the forwarded headers from Envoy Gateway, generating wrong redirect URLs.

**Fix:** Remove `KC_PROXY` and keep only `KC_PROXY_HEADERS`:

```yaml
extraEnvVars:
  - name: KC_PROXY_HEADERS
    value: "xforwarded"
  - name: KC_HTTP_ENABLED
    value: "true"
  # Remove KC_PROXY=edge entirely
```

#### Issue 3: Missing `KC_HOSTNAME_STRICT_HTTPS`

When Envoy Gateway terminates TLS and forwards HTTP to Keycloak on port 8080, Keycloak may generate `http://` redirect URIs if it doesn't enforce HTTPS.

**Fix:** Add to `values.yaml` extraEnvVars:

```yaml
  - name: KC_HOSTNAME_STRICT_HTTPS
    value: "true"
```

#### Issue 4: Web Origins Missing for Mobile

The `mindstate-ui` client has:
```json
"webOrigins": ["https://ai.preprodmindstate.cloud"]
```

For Capacitor/Tauri apps, CORS needs `*` or explicit capacitor origins.

**Fix:** Update webOrigins:
```json
"webOrigins": [
  "https://ai.preprodmindstate.cloud",
  "capacitor://localhost",
  "http://localhost",
  "*"
]
```

### Applying the Keycloak Fixes

#### Step 1: Update realm-mindstate.json

Edit `infra/preprod/preprod-charts/preprod-Keycloack/files/realm-mindstate.json`:

For the `mindstate-ui` client (line ~209):
```json
{
  "clientId": "mindstate-ui",
  "rootUrl": "https://ai.preprodmindstate.cloud",
  "redirectUris": [
    "https://ai.preprodmindstate.cloud/*",
    "mindstate://callback",
    "http://localhost:*"
  ],
  "webOrigins": [
    "https://ai.preprodmindstate.cloud",
    "capacitor://localhost",
    "http://localhost",
    "*"
  ],
  ...
}
```

For the `mindstate-preprod` service client (line ~243):
```json
{
  "clientId": "mindstate-preprod",
  "redirectUris": [
    "https://ai.preprodmindstate.cloud/*",
    "mindstate://callback"
  ],
  "webOrigins": [
    "https://ai.preprodmindstate.cloud/ai",
    "*"
  ],
  ...
}
```

#### Step 2: Update Keycloak values.yaml

Edit `infra/preprod/preprod-charts/preprod-Keycloack/values.yaml`:

```yaml
extraEnvVars:
  # REMOVED: KC_PROXY=edge (deprecated in Keycloak 24+)
  - name: KC_PROXY_HEADERS
    value: "xforwarded"
  - name: KC_HTTP_ENABLED
    value: "true"

  - name: KC_HOSTNAME_URL
    value: "https://auth.preprodmindstate.cloud"
  - name: KC_HOSTNAME_ADMIN_URL
    value: "https://keycloak.preprodmindstate.cloud"

  - name: KC_HOSTNAME_STRICT
    value: "false"
  - name: KC_HOSTNAME_STRICT_BACKCHANNEL
    value: "true"
  - name: KC_HOSTNAME_STRICT_HTTPS
    value: "true"
```

#### Step 3: Deploy the Fix

```bash
# 1. Upgrade Helm release (regenerates the realm configmap)
cd infra/preprod/preprod-charts
helm dependency update .
helm upgrade mindstate-preprod . \
  --namespace mindstate-preprod \
  --wait --timeout 10m

# 2. Force Keycloak to re-import the realm
kubectl -n mindstate-preprod rollout restart deployment/keycloak

# 3. Wait for Keycloak to be ready
kubectl -n mindstate-preprod rollout status deployment/keycloak --timeout=300s

# 4. Verify Keycloak is healthy
kubectl -n mindstate-preprod logs deployment/keycloak --tail=50 | grep -i "import\|redirect\|hostname"

# 5. Test redirect from browser
# Open: https://auth.preprodmindstate.cloud/realms/mindstate/.well-known/openid-configuration
# Verify all URLs use https://auth.preprodmindstate.cloud
```

#### Step 4: If Realm Import Doesn't Update Redirect URIs

If Keycloak cached the old realm config, manually update via admin API:

```bash
# Port-forward to Keycloak
kubectl -n mindstate-preprod port-forward svc/keycloak 8080:8080

# Get admin token
ADMIN_TOKEN=$(curl -s -X POST \
  "http://localhost:8080/realms/master/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=adminmindstate" \
  -d "password=admin@MindState_2025.." \
  -d "grant_type=password" \
  -d "client_id=admin-cli" | jq -r '.access_token')

# Get the mindstate-ui client UUID
CLIENT_UUID=$(curl -s \
  "http://localhost:8080/admin/realms/mindstate/clients?clientId=mindstate-ui" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq -r '.[0].id')

# Update redirect URIs
curl -s -X PUT \
  "http://localhost:8080/admin/realms/mindstate/clients/$CLIENT_UUID" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "clientId": "mindstate-ui",
    "redirectUris": [
      "https://ai.preprodmindstate.cloud/*",
      "mindstate://callback",
      "http://localhost:*"
    ],
    "webOrigins": [
      "https://ai.preprodmindstate.cloud",
      "capacitor://localhost",
      "http://localhost",
      "*"
    ]
  }'

echo "Redirect URIs updated successfully"
```

---

## Verification & Troubleshooting

### Quick Health Checks

```bash
# All pods running?
kubectl get pods -n mindstate-preprod

# All services have endpoints?
kubectl get endpoints -n mindstate-preprod

# Gateway programmed?
kubectl get gateway -n mindstate-preprod -o wide

# All HTTPRoutes accepted?
kubectl get httproutes -n mindstate-preprod

# TLS certs ready?
kubectl get certificates -n mindstate-preprod

# Check Envoy proxy service has external IP
kubectl get svc -n envoy-gateway-system
```

### Test Keycloak Redirect Flow

```bash
# 1. Check OIDC discovery endpoint (all URLs should be HTTPS)
curl -s https://auth.preprodmindstate.cloud/realms/mindstate/.well-known/openid-configuration | jq '.authorization_endpoint, .token_endpoint, .issuer'

# Expected:
# "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth"
# "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/token"
# "https://auth.preprodmindstate.cloud/realms/mindstate"

# 2. Check the UI is serving
curl -s -o /dev/null -w "%{http_code}" https://ai.preprodmindstate.cloud/

# 3. Check AI health
curl -s https://ai.preprodmindstate.cloud/ai/api/health

# 4. Check redirect URI is valid (should return login page, NOT error)
curl -s -o /dev/null -w "%{http_code}" \
  "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth?client_id=mindstate-ui&redirect_uri=https%3A%2F%2Fai.preprodmindstate.cloud%2F&response_type=code&scope=openid"
# Expected: 200 (login page)

# 5. Test mobile redirect URI (should return 200, not 400)
curl -s -o /dev/null -w "%{http_code}" \
  "https://auth.preprodmindstate.cloud/realms/mindstate/protocol/openid-connect/auth?client_id=mindstate-ui&redirect_uri=mindstate%3A%2F%2Fcallback&response_type=code&scope=openid"
# Expected: 200 (login page) -- currently returns 400 without the fix
```

### Common Troubleshooting

```bash
# Keycloak not starting?
kubectl -n mindstate-preprod describe pod -l app=keycloak
kubectl -n mindstate-preprod logs deployment/keycloak --previous

# Certificate not issuing?
kubectl describe certificate ai-tls -n mindstate-preprod
kubectl describe certificaterequest -n mindstate-preprod
kubectl logs -n cert-manager deployment/cert-manager

# Gateway not routing traffic?
kubectl describe gateway mindstate-gateway -n mindstate-preprod
kubectl logs -n envoy-gateway-system deployment/envoy-gateway

# UI shows blank page?
kubectl -n mindstate-preprod exec -it deployment/ui-preprod -- cat /usr/share/nginx/html/index.html | head -20

# DB connection issues?
kubectl -n mindstate-preprod exec -it deployment/postgres -- psql -U postgres -c '\l'
```

---

## Rollback Procedure

```bash
# Rollback Helm release to previous revision
helm history mindstate-preprod -n mindstate-preprod
helm rollback mindstate-preprod <REVISION> -n mindstate-preprod

# Rollback a specific deployment image
kubectl -n mindstate-preprod rollout undo deployment/ui-preprod
kubectl -n mindstate-preprod rollout undo deployment/ai-preprod
kubectl -n mindstate-preprod rollout undo deployment/keycloak

# Check rollback status
kubectl -n mindstate-preprod rollout status deployment/ui-preprod
```

---

## CI/CD Reference

The GitHub Actions workflow (`.github/workflows/deploy-preprod.yml`) automates:

1. **Build** UI + AI Docker images
2. **Push** to GHCR with tag `preprod-<SHA>`
3. **Deploy** via `kubectl set image` rolling update

Trigger manually from GitHub Actions > "Build & Deploy to Preprod" > Run workflow.

---

## File Reference

| File | Purpose |
|------|---------|
| `infra/preprod/namespace.yaml` | Namespace definition |
| `infra/preprod/ghcr-creds-secret-preprod.yaml` | GHCR pull secret |
| `infra/preprod/docker-hub-creds-secret.yaml` | Docker Hub pull secret |
| `infra/preprod/preprod-charts/Chart.yaml` | Umbrella Helm chart |
| `infra/preprod/preprod-charts/preprod-ui/` | UI deployment, service, nginx configmap |
| `infra/preprod/preprod-charts/preprod-ai/` | AI deployment, service, secrets |
| `infra/preprod/preprod-charts/preprod-api/` | NestJS API deployment |
| `infra/preprod/preprod-charts/preprod-Keycloack/` | Keycloak + realm import + theme |
| `infra/preprod/preprod-charts/preprod-postgres/` | PostgreSQL with PVC |
| `infra/preprod/preprod-charts/preprod-qdrant/` | Qdrant vector DB |
| `infra/preprod/preprod-charts/preprod-MiniO/` | MinIO object storage |
| `infra/preprod/preprod-charts/preprod-api-gateway/` | Envoy Gateway + HTTPRoutes |
| `infra/preprod/preprod-charts/preprod-Cert-Manager/` | TLS certificates |
| `infra/preprod/preprod-charts/preprod-nexus/` | Nexus artifact repository |
| `.github/workflows/deploy-preprod.yml` | CI/CD pipeline |
