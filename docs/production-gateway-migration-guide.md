# Production: Nginx Ingress → API Gateway Migration Guide

**Date:** March 2026  
**Environment:** Production (`mindstate-ai` namespace)  
**Cluster:** Hetzner Cloud (`nbg1`)  
**Based on:** Preprod migration (lessons learned included)

---

## Table of Contents

1. [Overview](#overview)
2. [Production Inventory](#production-inventory)
3. [Prerequisites Checklist](#prerequisites-checklist)
4. [Phase 1: Install Envoy Gateway](#phase-1-install-envoy-gateway)
5. [Phase 2: Create API Gateway Chart](#phase-2-create-api-gateway-chart)
6. [Phase 3: Deploy (Parallel with Nginx)](#phase-3-deploy-parallel-with-nginx)
7. [Phase 4: DNS Cutover](#phase-4-dns-cutover)
8. [Phase 5: Cleanup](#phase-5-cleanup)
9. [Rollback Plan](#rollback-plan)
10. [Verification Checklist](#verification-checklist)
11. [Lessons Learned from Preprod](#lessons-learned-from-preprod)
12. [File Reference](#file-reference)

---

## Overview

This guide migrates the **production** MindState AI platform from **nginx-ingress** to **Kubernetes Gateway API** using **Envoy Gateway v1.2.0**.

### What Changes

| Before | After |
|--------|-------|
| 6 `Ingress` resources | 1 `Gateway` + 8 `HTTPRoute` resources |
| UI nginx proxies `/ai/` to backend | Gateway routes `/ai/` directly to AI service |
| Rate limiting via nginx annotations | `BackendTrafficPolicy` CRD |
| `sub_filter` hacks for MinIO URLs | Fix at application level (use `MINIO_URL` env var) |
| Mixed-content JS injection | HTTPS enforced at Gateway edge |

### What Stays the Same

- All backend services (ai, api, keycloak, minio, etc.)
- TLS certificates (cert-manager continues managing them)
- DNS domain (`*.mindstate.tech`)
- ArgoCD deployment pipeline

---

## Production Inventory

### Current Ingress Resources

| Ingress Name | Host | Backend Service | Port | TLS Secret |
|-------------|------|-----------------|------|------------|
| `ai-ingress` | `ai.mindstate.tech` | `ui:80` | 80 | `ai-tls-secret` |
| `keycloak-auth-ingress` | `auth.mindstate.tech` | `keycloak:8080` | 8080 | `keycloak-subdomain-tls-secret` |
| `keycloak-ingress` | `keycloak.mindstate.tech` | `keycloak:8080` | 8080 | `keycloak-tls-secret` |
| `minio-ingress` | `s3.mindstate.tech` | `minio:9000` | 9000 | `minio-tls-secret` |
| `minio-ingress` | `minio.mindstate.tech` | `minio:9001` | 9001 | `minio-tls-secret` |
| `grafana-ingress` | `monitoring.mindstate.tech` | `prometheus-grafana:80` | 80 | `mindstate-monitoring-tls` |

### Services

| Service | Port | Namespace |
|---------|------|-----------|
| `ui` | 80 | `mindstate-ai` |
| `ai` | 8000 | `mindstate-ai` |
| `api` | 3000 | `mindstate-ai` |
| `keycloak` | 8080 | `mindstate-ai` |
| `minio` | 9000, 9001 | `mindstate-ai` |
| `postgres` | 5432 | `mindstate-ai` |
| `qdrant` | 6333 | `mindstate-ai` |

### Certificate Resources

| Certificate | Secret | DNS | Issuer |
|------------|--------|-----|--------|
| `ai-tls` | `ai-tls-secret` | `ai.mindstate.tech` | `mindstate-letsencrypt-prod` |
| `keycloak-tls` | `keycloak-tls-secret` | `keycloak.mindstate.tech` | `mindstate-letsencrypt-prod` |
| `keycloak-subdomain-tls` | `keycloak-subdomain-tls-secret` | `auth.mindstate.tech` | `mindstate-letsencrypt-prod` |
| `minio-tls` | `minio-tls-secret` | `s3.mindstate.tech`, `minio.mindstate.tech` | `mindstate-letsencrypt-prod` |
| `mindstate-monitoring-tls` | `mindstate-monitoring-tls` | `monitoring.mindstate.tech` | `mindstate-letsencrypt-prod` |

### DNS Provider

- **GoDaddy** (cert-manager uses DNS-01 via GoDaddy webhook)
- DNS records hosted on GoDaddy (not Cloudflare like preprod)

---

## Prerequisites Checklist

Run these checks BEFORE starting:

```bash
# 1. Verify Kubernetes version (needs ≥ 1.27)
kubectl version --short

# 2. Verify Helm version (needs ≥ 3.12)
helm version

# 3. Verify you have cluster-admin
kubectl auth can-i create crd --all-namespaces

# 4. Verify current ingress is healthy
kubectl get ingress -n mindstate-ai
kubectl get pods -n ingress-nginx

# 5. Verify cert-manager is running
kubectl get pods -n cert-manager

# 6. Note the current nginx-ingress external IP (for rollback)
kubectl get svc -n ingress-nginx
# Record the EXTERNAL-IP: _______________

# 7. Check disk space and resources
kubectl top nodes
```

---

## Phase 1: Install Envoy Gateway

> **IMPORTANT:** Do NOT install Gateway API CRDs separately. Let the Helm chart manage them to avoid ownership conflicts.

```bash
# Install Envoy Gateway (includes CRDs)
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace

# Wait for it to be ready (takes ~60 seconds)
kubectl wait --for=condition=Available deployment/envoy-gateway \
  -n envoy-gateway-system --timeout=120s

# Verify CRDs are installed
kubectl get crd gateways.gateway.networking.k8s.io
kubectl get crd httproutes.gateway.networking.k8s.io
kubectl get crd gatewayclasses.gateway.networking.k8s.io
kubectl get crd backendtrafficpolicies.gateway.envoyproxy.io

# Verify pods
kubectl get pods -n envoy-gateway-system
```

**Expected output:**
```
NAME                              READY   STATUS    RESTARTS   AGE
envoy-gateway-xxxx-xxxx          1/1     Running   0          60s
```

### Troubleshooting Phase 1

If you see CRD conflicts (e.g., "already exists"):
```bash
# Clean uninstall and retry
helm uninstall envoy-gateway -n envoy-gateway-system
kubectl delete crd gateways.gateway.networking.k8s.io
kubectl delete crd gatewayclasses.gateway.networking.k8s.io
kubectl delete crd httproutes.gateway.networking.k8s.io
kubectl delete crd referencegrants.gateway.networking.k8s.io
kubectl delete crd backendtrafficpolicies.gateway.envoyproxy.io
kubectl delete crd clienttrafficpolicies.gateway.envoyproxy.io
kubectl delete crd securitypolicies.gateway.envoyproxy.io
kubectl delete crd envoyproxies.gateway.envoyproxy.io
kubectl delete namespace envoy-gateway-system --ignore-not-found

# Wait 30 seconds, then reinstall
sleep 30
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace
```

---

## Phase 2: Create API Gateway Chart

### Step 2.1: Create the Hetzner EnvoyProxy Config

This must be applied **before** the Gateway, because Hetzner Cloud requires location annotations on LoadBalancer services.

```bash
cat <<'EOF' | kubectl apply -f -
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: hetzner-proxy-config
  namespace: envoy-gateway-system
spec:
  provider:
    type: Kubernetes
    kubernetes:
      envoyService:
        annotations:
          load-balancer.hetzner.cloud/location: "nbg1"
          load-balancer.hetzner.cloud/name: "mindstate-prod-gateway"
          load-balancer.hetzner.cloud/use-private-ip: "true"
EOF
```

### Step 2.2: Create the API Gateway Subchart

Create directory structure:

```bash
mkdir -p infra/k8s/charts/api-gateway/templates
```

#### `infra/k8s/charts/api-gateway/Chart.yaml`

```yaml
apiVersion: v2
name: api-gateway
description: MindState AI Production — Kubernetes Gateway API (Envoy)
version: 1.0.0
```

#### `infra/k8s/charts/api-gateway/values.yaml`

```yaml
gateway:
  name: mindstate-gateway
  namespace: mindstate-ai
  className: envoy

hosts:
  ui: ai.mindstate.tech
  auth: auth.mindstate.tech
  keycloak: keycloak.mindstate.tech
  s3: s3.mindstate.tech
  minio: minio.mindstate.tech

tls:
  ai:
    secretName: ai-tls-secret
  keycloak:
    secretName: keycloak-subdomain-tls-secret
  keycloakLegacy:
    secretName: keycloak-tls-secret
  minio:
    secretName: minio-tls-secret

services:
  ui:
    name: ui
    port: 80
  ai:
    name: ai
    port: 8000
  api:
    name: api
    port: 3000
  keycloak:
    name: keycloak
    port: 8080
  minioS3:
    name: minio
    port: 9000
  minioConsole:
    name: minio
    port: 9001

timeouts:
  ai:
    request: "3600s"
    backendRequest: "3600s"
  default:
    request: "60s"
    backendRequest: "60s"

maxRequestBodySize: "2048m"

certManager:
  clusterIssuer: mindstate-letsencrypt-prod
```

#### `infra/k8s/charts/api-gateway/templates/gateway.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: {{ .Values.gateway.className }}
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
  parametersRef:
    group: gateway.envoyproxy.io
    kind: EnvoyProxy
    name: hetzner-proxy-config
    namespace: envoy-gateway-system
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: {{ .Values.gateway.name }}
  namespace: {{ .Values.gateway.namespace }}
  annotations:
    cert-manager.io/cluster-issuer: {{ .Values.certManager.clusterIssuer }}
spec:
  gatewayClassName: {{ .Values.gateway.className }}
  listeners:
    - name: http-redirect
      port: 80
      protocol: HTTP
      allowedRoutes:
        namespaces:
          from: Same

    - name: https-ai
      hostname: {{ .Values.hosts.ui }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.ai.secretName }}
      allowedRoutes:
        namespaces:
          from: Same

    - name: https-auth
      hostname: {{ .Values.hosts.auth }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.keycloak.secretName }}
      allowedRoutes:
        namespaces:
          from: Same

    - name: https-keycloak
      hostname: {{ .Values.hosts.keycloak }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.keycloakLegacy.secretName }}
      allowedRoutes:
        namespaces:
          from: Same

    - name: https-s3
      hostname: {{ .Values.hosts.s3 }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.minio.secretName }}
      allowedRoutes:
        namespaces:
          from: Same

    - name: https-minio
      hostname: {{ .Values.hosts.minio }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.minio.secretName }}
      allowedRoutes:
        namespaces:
          from: Same
```

#### `infra/k8s/charts/api-gateway/templates/httproute-ui.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ui-route
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: https-ai
  hostnames:
    - {{ .Values.hosts.ui }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /ai/
      backendRefs:
        - name: {{ .Values.services.ai.name }}
          port: {{ .Values.services.ai.port }}

    - matches:
        - path:
            type: PathPrefix
            value: /api/
      backendRefs:
        - name: {{ .Values.services.api.name }}
          port: {{ .Values.services.api.port }}

    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.ui.name }}
          port: {{ .Values.services.ui.port }}
```

> **IMPORTANT:** Do NOT add inline `timeouts` to HTTPRoute rules. Use `BackendTrafficPolicy` instead. Inline timeouts caused silent routing failures in preprod with Envoy Gateway v1.2.0.

#### `infra/k8s/charts/api-gateway/templates/httproute-keycloak.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: keycloak-auth-route
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: https-auth
  hostnames:
    - {{ .Values.hosts.auth }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.keycloak.name }}
          port: {{ .Values.services.keycloak.port }}
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: keycloak-legacy-route
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: https-keycloak
  hostnames:
    - {{ .Values.hosts.keycloak }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.keycloak.name }}
          port: {{ .Values.services.keycloak.port }}
```

#### `infra/k8s/charts/api-gateway/templates/httproute-minio.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: minio-s3-route
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: https-s3
  hostnames:
    - {{ .Values.hosts.s3 }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.minioS3.name }}
          port: {{ .Values.services.minioS3.port }}
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: minio-console-route
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: https-minio
  hostnames:
    - {{ .Values.hosts.minio }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.minioConsole.name }}
          port: {{ .Values.services.minioConsole.port }}
```

#### `infra/k8s/charts/api-gateway/templates/httproute-redirect.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: http-to-https-redirect
  namespace: {{ .Values.gateway.namespace }}
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      sectionName: http-redirect
  rules:
    - filters:
        - type: RequestRedirect
          requestRedirect:
            scheme: https
            statusCode: 301
```

#### `infra/k8s/charts/api-gateway/templates/backend-policy-ai.yaml`

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: ai-backend-policy
  namespace: {{ .Values.gateway.namespace }}
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: ui-route
  timeout:
    tcp:
      connectTimeout: 15s
    http:
      connectionIdleTimeout: 3600s
      maxConnectionDuration: 3600s
  retry:
    numRetries: 2
    retryOn:
      httpStatusCodes:
        - 502
        - 503
        - 504
    perRetry:
      backOff:
        baseInterval: "1s"
        maxInterval: "10s"
```

> **IMPORTANT:** `retryOn` must use `httpStatusCodes` (map format), NOT string arrays like `["gateway-error"]`. This was a preprod issue with Envoy Gateway v1.2.0.
> **IMPORTANT:** Do NOT use `maxConnectionDuration: 0s` — use `3600s` (tested value from preprod). Do NOT add `requestTimeout` or `perRetry.timeout` fields unless you've tested them.

#### `infra/k8s/charts/api-gateway/templates/traffic-policies.yaml`

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: global-client-policy
  namespace: {{ .Values.gateway.namespace }}
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: {{ .Values.gateway.name }}
  timeout:
    http:
      requestReceivedTimeout: "3600s"
```

> **IMPORTANT:** Do NOT use `.spec.http` or `.spec.headers.xForwardedFor` — these fields don't exist in Envoy Gateway v1.2.0 schema.

### Step 2.3: Add to Umbrella Chart

Edit `infra/k8s/charts/Chart.yaml` — add the new dependency:

```yaml
dependencies:
  # ... existing deps ...
  - name: api-gateway
    version: 1.0.0
    repository: file://./api-gateway
```

---

## Phase 3: Deploy (Parallel with Nginx)

> **CRITICAL:** Keep the UI nginx ConfigMap WITH the `/ai/` proxy_pass during this phase. DNS still points to nginx-ingress. Removing the proxy_pass before DNS cutover will break the app.

```bash
cd infra/k8s/charts

# Update Helm dependencies
helm dependency update .

# Deploy (creates Gateway + HTTPRoutes alongside existing nginx)
helm upgrade --install mindstate-stack . \
  -n mindstate-ai \
  --wait

# Verify Gateway is programmed
kubectl get gateway mindstate-gateway -n mindstate-ai
```

**Expected:** `Programmed: True` with an external IP address.

### If Gateway IP is `<pending>`

This means the Hetzner LoadBalancer annotation is missing. Apply the EnvoyProxy config:

```bash
# Check if EnvoyProxy exists
kubectl get envoyproxy -n envoy-gateway-system

# If missing, apply it (see Step 2.1)
# Then restart the Envoy proxy deployment
kubectl rollout restart deployment -n envoy-gateway-system \
  -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway
```

### Verify All Routes

```bash
# All routes should show "Accepted: True"
kubectl get httproute -n mindstate-ai

# Check for issues
kubectl describe gateway mindstate-gateway -n mindstate-ai
kubectl get events -n mindstate-ai --field-selector reason=ReconcileError
```

### If Helm field manager conflicts appear

```bash
# Delete the conflicting resource, then re-run helm upgrade
kubectl delete configmap ui-nginx -n mindstate-ai
# or: kubectl delete deployment ai -n mindstate-ai
# Then re-run:
helm upgrade --install mindstate-stack . -n mindstate-ai
```

### Record the Gateway IP

```bash
GATEWAY_IP=$(kubectl get gateway mindstate-gateway -n mindstate-ai \
  -o jsonpath='{.status.addresses[0].value}')
echo "Gateway IP: $GATEWAY_IP"

# Test the gateway directly (may fail from within the cluster due to hairpin NAT)
# This is normal on Hetzner — test from an external machine instead
```

---

## Phase 4: DNS Cutover

### Step 4.1: Record Current DNS (For Rollback)

```bash
# Record current IPs
dig +short ai.mindstate.tech
dig +short auth.mindstate.tech
dig +short keycloak.mindstate.tech
dig +short s3.mindstate.tech
dig +short minio.mindstate.tech

# Save these values:
# OLD nginx-ingress IP: _______________
# NEW gateway IP:       _______________
```

### Step 4.2: Update DNS Records

In **GoDaddy DNS Management** for `mindstate.tech`:

| Record | Type | Name | Old Value | New Value |
|--------|------|------|-----------|-----------|
| 1 | A | `ai` | (nginx IP) | `<GATEWAY_IP>` |
| 2 | A | `auth` | (nginx IP) | `<GATEWAY_IP>` |
| 3 | A | `keycloak` | (nginx IP) | `<GATEWAY_IP>` |
| 4 | A | `s3` | (nginx IP) | `<GATEWAY_IP>` |
| 5 | A | `minio` | (nginx IP) | `<GATEWAY_IP>` |

> **Note:** `monitoring.mindstate.tech` (Grafana) stays on nginx-ingress unless you also create an HTTPRoute for it.

### Step 4.3: Verify DNS Propagation

```bash
# Wait for DNS propagation (GoDaddy TTL is usually 600s)
sleep 600

# Verify DNS resolves to new IP
dig +short ai.mindstate.tech
# Should show: <GATEWAY_IP>

# Test each service
curl -sk https://ai.mindstate.tech/ | head -5
curl -sk https://ai.mindstate.tech/ai/api/health
curl -sk https://auth.mindstate.tech/realms/mindstate/.well-known/openid-configuration | head -3
curl -sk https://keycloak.mindstate.tech/ -w "\nHTTP: %{http_code}\n" | tail -2
curl -sk https://s3.mindstate.tech/minio/health/live
curl -sk https://minio.mindstate.tech/ | head -5
```

### Step 4.4: Simplify UI Nginx ConfigMap (After DNS Verified)

**Only do this after all tests pass with the new Gateway.**

Update `infra/k8s/charts/ui/templates/configmap-nginx.yaml` to remove the `/ai/` proxy:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ui-nginx
  namespace: mindstate-ai
data:
  default.conf.template: |
    server {
      listen 80;

      root /usr/share/nginx/html;
      include /etc/nginx/mime.types;

      location / {
        try_files $uri $uri/ /index.html;
      }

      location /healthz {
        access_log off;
        return 200 'ok';
        add_header Content-Type text/plain;
      }

      location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
      }
    }
```

Then deploy:

```bash
# Delete ConfigMap first (avoids Helm field manager conflicts)
kubectl delete configmap ui-nginx -n mindstate-ai
helm upgrade --install mindstate-stack . -n mindstate-ai

# Restart UI pods to pick up new config
kubectl rollout restart deployment ui -n mindstate-ai
kubectl rollout status deployment ui -n mindstate-ai

# Verify the pod has the new config
POD=$(kubectl get pods -n mindstate-ai -l app=ui -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n mindstate-ai $POD -- cat /etc/nginx/conf.d/default.conf | head -20
```

---

## Phase 5: Cleanup

### Step 5.1: Delete Old Ingress Resources

```bash
kubectl delete ingress ai-ingress keycloak-auth-ingress keycloak-ingress minio-ingress \
  -n mindstate-ai --ignore-not-found
```

### Step 5.2: Remove Ingress Templates from Git

Delete these files from the repo (they are replaced by the api-gateway chart):

| File to Delete | Replaced By |
|---------------|-------------|
| `charts/ui/ingress-ui.yaml` | `api-gateway/templates/httproute-ui.yaml` |
| `charts/ui/templates/ingress-ui.yaml` (if exists) | `api-gateway/templates/httproute-ui.yaml` |
| `charts/keycloak/keycloak-auth-ingress.yaml` | `api-gateway/templates/httproute-keycloak.yaml` |
| `charts/keycloak/keycloak-ingress.yaml` | `api-gateway/templates/httproute-keycloak.yaml` |
| `charts/MiniO/minio-ingress.yaml` | `api-gateway/templates/httproute-minio.yaml` |

> **Keep** `charts/monitoring/grafana-ingress.yaml` unless you create an HTTPRoute for Grafana.

### Step 5.3: (Optional) Uninstall Nginx-Ingress Controller

Only after all services are confirmed working through the Gateway:

```bash
# Check if any other namespaces still use nginx Ingress
kubectl get ingress --all-namespaces | grep nginx

# If only monitoring/ArgoCD remain, keep nginx for those OR migrate them too
# If nothing uses nginx anymore:
helm uninstall ingress-nginx -n ingress-nginx
```

---

## Rollback Plan

If something goes wrong after DNS cutover:

### Immediate Rollback (< 5 minutes)

```bash
# 1. Revert DNS in GoDaddy back to the old nginx-ingress IP
# (do this in the GoDaddy web UI)

# 2. If you already simplified the UI nginx ConfigMap, restore it:
cd infra/k8s/charts
git checkout HEAD~1 -- ui/templates/configmap-nginx.yaml
kubectl delete configmap ui-nginx -n mindstate-ai
helm upgrade --install mindstate-stack . -n mindstate-ai
kubectl rollout restart deployment ui -n mindstate-ai

# 3. Restore deleted Ingress resources (if any were deleted)
helm upgrade --install mindstate-stack . -n mindstate-ai
```

### Full Rollback

```bash
# Delete the Gateway and all HTTPRoutes
kubectl delete gateway mindstate-gateway -n mindstate-ai
kubectl delete httproute --all -n mindstate-ai
kubectl delete backendtrafficpolicy --all -n mindstate-ai
kubectl delete clienttrafficpolicy --all -n mindstate-ai

# Uninstall Envoy Gateway
helm uninstall envoy-gateway -n envoy-gateway-system

# Redeploy with original chart (without api-gateway dependency)
git checkout main -- infra/k8s/charts/Chart.yaml
cd infra/k8s/charts
helm dependency update .
helm upgrade --install mindstate-stack . -n mindstate-ai
```

---

## Verification Checklist

Run these after each phase to confirm everything works:

| # | Test | Command | Expected Result |
|---|------|---------|-----------------|
| 1 | UI loads | `curl -sk https://ai.mindstate.tech/ \| head -5` | HTML with `<div id="root">` |
| 2 | AI backend | `curl -sk https://ai.mindstate.tech/ai/api/health` | `{"detail":"Missing Bearer token"}` (401) |
| 3 | NestJS API | `curl -sk https://ai.mindstate.tech/api/health` | API response or 404 |
| 4 | Keycloak (auth) | `curl -sk https://auth.mindstate.tech/realms/mindstate/.well-known/openid-configuration \| head -3` | JSON with OIDC endpoints |
| 5 | Keycloak (legacy) | `curl -sk https://keycloak.mindstate.tech/` | Keycloak page |
| 6 | MinIO S3 | `curl -sk https://s3.mindstate.tech/minio/health/live` | 200 OK |
| 7 | MinIO Console | `curl -sk https://minio.mindstate.tech/ \| head -5` | MinIO Console HTML |
| 8 | HTTPS redirect | `curl -sI http://ai.mindstate.tech/ \| grep Location` | `Location: https://...` (301) |
| 9 | LLM streaming | Open UI, send a chat message | SSE events stream correctly |
| 10 | File upload | Upload a document via UI | File appears in MinIO |

### Gateway Health Commands

```bash
# Gateway status
kubectl get gateway mindstate-gateway -n mindstate-ai -o wide

# All routes and their status
kubectl get httproute -n mindstate-ai

# Policies
kubectl get backendtrafficpolicy,clienttrafficpolicy -n mindstate-ai

# Envoy proxy logs
kubectl logs -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway \
  -n envoy-gateway-system --tail=50

# Envoy Gateway controller logs
kubectl logs deployment/envoy-gateway -n envoy-gateway-system --tail=50
```

---

## Lessons Learned from Preprod

These issues were encountered and resolved during the preprod migration. Follow the instructions above carefully to avoid them.

### 1. CRD Ownership Conflicts

**Problem:** Installing Gateway API CRDs with `kubectl apply` then installing Envoy Gateway via Helm causes the CRDs to have conflicting field managers.

**Solution:** Let the Helm chart install the CRDs. Do NOT run `kubectl apply -f standard-install.yaml` separately. If you already did, clean-uninstall everything first (see Phase 1 troubleshooting).

### 2. Hetzner LoadBalancer Stays `<pending>`

**Problem:** The Envoy data-plane Service gets a LoadBalancer type but Hetzner's `hcloud-controller-manager` requires a location annotation.

**Solution:** The `EnvoyProxy` resource (Step 2.1) adds the annotation `load-balancer.hetzner.cloud/location: "nbg1"` to the generated Service. This must be applied BEFORE the Gateway is created.

### 3. Inline `timeouts` in HTTPRoute Cause Silent Failures

**Problem:** Adding `timeouts.request` / `timeouts.backendRequest` directly in HTTPRoute rules causes Envoy Gateway v1.2.0 to silently skip those rules. Traffic falls through to the catch-all `/` rule.

**Solution:** Use `BackendTrafficPolicy` for timeouts instead. The HTTPRoute should only have `matches` and `backendRefs`.

### 4. `retryOn` Must Be a Map, Not String Array

**Problem:** `BackendTrafficPolicy.spec.retry.retryOn` expects `httpStatusCodes: [502, 503, 504]`, not `retryOn: ["gateway-error"]`.

**Solution:** Use the map format shown in the template above.

### 5. `ClientTrafficPolicy` Has Limited Fields in v1.2.0

**Problem:** `.spec.http`, `.spec.headers.xForwardedFor` don't exist in the v1.2.0 schema.

**Solution:** Use `timeout.http.requestReceivedTimeout` only. Advanced header config requires Envoy Gateway v1.3+.

### 6. Helm Three-Way Merge Won't Update ConfigMaps

**Problem:** If a ConfigMap was originally created by `kubectl apply` or has field manager conflicts, `helm upgrade` won't update it.

**Solution:** `kubectl delete configmap <name> -n <ns>` then `helm upgrade`. This lets Helm recreate it with proper ownership.

### 7. Cannot Curl Gateway IP from Inside the Cluster

**Problem:** `curl https://<gateway-ip>` from the Hetzner server returns `000` / "Connection reset".

**Solution:** This is normal — Hetzner LoadBalancers don't support hairpin NAT. Test from an external machine or use `dig` + browser instead.

### 8. DNS Through Cloudflare/CDN Overrides Your IP

**Problem:** If DNS uses Cloudflare proxy (orange cloud), traffic goes to Cloudflare → origin server, NOT your Gateway IP.

**Solution:** Either disable Cloudflare proxy or update the origin IP in Cloudflare to your Gateway IP. For GoDaddy (production), this isn't an issue — DNS points directly to the IP.

### 9. Don't Remove `/ai/` nginx Proxy Before DNS Cutover

**Problem:** Removing the `/ai/` proxy_pass from UI nginx while DNS still points to nginx-ingress breaks all backend API calls (405 errors).

**Solution:** Keep the proxy_pass during the parallel-run phase. Only remove it AFTER DNS cutover is verified (Phase 4, Step 4.4).

---

## File Reference

### New Files to Create

```
infra/k8s/charts/api-gateway/
├── Chart.yaml
├── values.yaml
└── templates/
    ├── envoy-proxy.yaml          # Hetzner Cloud LB annotations for Envoy data-plane
    ├── gateway.yaml              # GatewayClass + Gateway (6 listeners)
    ├── httproute-ui.yaml         # /ai/ → AI, /api/ → NestJS, / → UI
    ├── httproute-keycloak.yaml   # auth + keycloak subdomains
    ├── httproute-minio.yaml      # s3 + minio subdomains
    ├── httproute-redirect.yaml   # HTTP → HTTPS 301
    ├── backend-policy-ai.yaml    # AI timeouts + retry
    └── traffic-policies.yaml     # Global client policy
```

### Files to Modify

| File | Change |
|------|--------|
| `infra/k8s/charts/Chart.yaml` | Add `api-gateway` dependency |
| `infra/k8s/charts/ui/templates/configmap-nginx.yaml` | Remove `/ai/` proxy, `sub_filter`, JS hack (after DNS cutover) |

### Files to Delete (After Migration Verified)

| File | Replaced By |
|------|-------------|
| `charts/ui/ingress-ui.yaml` | `api-gateway/templates/httproute-ui.yaml` |
| `charts/keycloak/keycloak-auth-ingress.yaml` | `api-gateway/templates/httproute-keycloak.yaml` |
| `charts/keycloak/keycloak-ingress.yaml` | `api-gateway/templates/httproute-keycloak.yaml` |
| `charts/MiniO/minio-ingress.yaml` | `api-gateway/templates/httproute-minio.yaml` |

---

## Quick Reference Commands

```bash
# View gateway status
kubectl get gateway mindstate-gateway -n mindstate-ai -o wide

# View all routes
kubectl get httproute -n mindstate-ai

# View policies
kubectl get backendtrafficpolicy,clienttrafficpolicy -n mindstate-ai

# Get external IP
kubectl get gateway mindstate-gateway -n mindstate-ai \
  -o jsonpath='{.status.addresses[0].value}'

# Debug routing
kubectl describe httproute ui-route -n mindstate-ai

# Envoy proxy logs
kubectl logs -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway \
  -n envoy-gateway-system --tail=100

# Envoy controller logs
kubectl logs deployment/envoy-gateway -n envoy-gateway-system --tail=100
```
