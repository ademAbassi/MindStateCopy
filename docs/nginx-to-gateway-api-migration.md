# Nginx Ingress → Kubernetes Gateway API Migration

**Date:** March 2026  
**Environment:** Preprod (`mindstate-preprod`)  
**Author:** MindState AI Platform Team

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Why Migrate?](#why-migrate)
3. [Architecture Comparison](#architecture-comparison)
4. [Current State (Nginx Ingress)](#current-state-nginx-ingress)
5. [Target State (Gateway API)](#target-state-gateway-api)
6. [File Mapping: Old → New](#file-mapping-old--new)
7. [Migration Steps](#migration-steps)
8. [Rollback Plan](#rollback-plan)
9. [Verification Checklist](#verification-checklist)
10. [FAQ & Troubleshooting](#faq--troubleshooting)

---

## Executive Summary

This document describes the migration of the **MindState AI preprod** environment from **nginx-ingress controller** (with inline nginx proxy in the UI container) to the **Kubernetes Gateway API** using **Envoy Gateway** as the implementation.

### Key Changes
- Replace 6 `Ingress` resources with 1 `Gateway` + 8 `HTTPRoute` resources
- Gateway handles `/ai/` routing directly to the AI backend (nginx `proxy_pass` retained during transition, removed after DNS cutover)
- Add structured rate limiting via `BackendTrafficPolicy`
- Add `EnvoyProxy` resource for Hetzner Cloud LoadBalancer annotations
- mTLS via `SecurityPolicy` deferred to Envoy Gateway v1.3+ (not supported in v1.2.0)
- Simplify the UI container to pure static file server (after DNS cutover)

### Current Migration Status (Preprod)
- **Gateway deployed:** IP `46.225.42.139`, all routes programmed
- **DNS:** Still routes through Cloudflare → nginx-ingress (`91.98.1.41`)
- **UI nginx:** `/ai/` proxy_pass **retained** — required while DNS points to nginx-ingress
- **Next step:** DNS cutover in Cloudflare to point to Gateway IP

---

## Why Migrate?

| Concern | Nginx Ingress | Gateway API |
|---------|--------------|-------------|
| **API status** | Frozen (no new features) | Official Kubernetes API, actively evolving |
| **Routing model** | Flat annotations on Ingress | Typed resources (Gateway, HTTPRoute, GRPCRoute) |
| **Role separation** | Single Ingress per team | Gateway (infra) vs. HTTPRoute (app teams) |
| **Rate limiting** | Vendor annotations | First-class `BackendTrafficPolicy` |
| **mTLS** | Vendor annotations | First-class `SecurityPolicy` |
| **Multi-protocol** | HTTP only (TCP/UDP via ConfigMap hacks) | HTTP, gRPC, TCP, TLS, UDP natively |
| **Portability** | Coupled to nginx-ingress controller | Implementation-agnostic (Envoy, Istio, Traefik, etc.) |
| **Observability** | Basic nginx metrics | Rich Envoy metrics, tracing, access logging |

---

## Architecture Comparison

### Before: Nginx Ingress

```
Internet
    │
    ▼
┌─────────────────────────────┐
│  Nginx Ingress Controller   │  (DaemonSet/Deployment)
│  Reads Ingress resources    │
└─────────┬───────────────────┘
          │ TLS termination
          ▼
┌───────────────────────────────────────────────────────────┐
│  Ingress Resources (6):                                   │
│  ├─ ai-ingress            → ui-preprod:80                 │
│  ├─ ai-ingress-superadmin → ui-preprod:80 (mTLS)          │
│  ├─ ui-ingress-trial      → ui-preprod:80 (rate limited)  │
│  ├─ keycloak-auth-ingress → keycloak:8080                 │
│  ├─ keycloak-ingress      → keycloak:8080                 │
│  └─ minio-ingress         → minio:9000/9001               │
└───────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────┐     ┌──────────────────┐
│  ui-preprod (:80)   │────▶│  ai-preprod      │
│  Nginx inside pod   │     │  (:8000)         │
│  - SPA at /         │     │  FastAPI backend  │
│  - Proxy /ai/ → AI  │     └──────────────────┘
│  - sub_filter hacks │
└─────────────────────┘
```

**Problems:**
- UI container doubles as a reverse proxy (couples frontend to backend routing)
- `sub_filter` hacks for mixed content and MinIO URL rewriting
- mTLS via annotations (brittle, hard to audit)
- Rate limiting via annotations (no per-route granularity)

### After: Gateway API

```
Internet
    │
    ▼
┌──────────────────────────────────────┐
│  Envoy Gateway (GatewayClass)        │
│  Reads Gateway + HTTPRoute CRDs      │
│  TLS termination, rate limiting,     │
│  mTLS, timeouts — all declarative    │
└─────────────┬────────────────────────┘
              │
    ┌─────────┼──────────────┐
    ▼         ▼              ▼
┌────────┐ ┌──────────┐ ┌──────────────┐
│ /ai/*  │ │ /*       │ │ Policies     │
│ → ai   │ │ → ui     │ │              │
│ :8000  │ │ :80      │ │ SecurityPol. │
└────────┘ └──────────┘ │ TrafficPol.  │
                        │ RateLimit    │
    ┌─────────────┐     └──────────────┘
    │ ui-preprod  │
    │ SPA + /ai/  │  (proxy retained during
    │ proxy_pass  │   transition; becomes
    │             │   pure SPA after DNS
    │             │   cutover)
    └─────────────┘
```

---

## Current State (Nginx Ingress)

### Hostnames & Routing

| Hostname | Ingress Resource | Backend | Features |
|----------|-----------------|---------|----------|
| `ai.preprodmindstate.cloud` | `ai-ingress` | `ui-preprod:80` | TLS, proxy buffering off, 2GB body |
| `ai.preprodmindstate.cloud/superadmin` | `ai-ingress-superadmin` | `ui-preprod:80`, `keycloak:8080`, `minio:9001` | mTLS (CN=superadmin) |
| `trial.preprodmindstate.cloud` | `ui-ingress-trial` | `ui-preprod:80` | Rate limit 1 rps, burst 100 |
| `auth.preprodmindstate.cloud` | `keycloak-auth-ingress` | `keycloak:8080` | TLS |
| `keycloak.preprodmindstate.cloud` | `keycloak-ingress` | `keycloak:8080` | TLS |
| `s3.preprodmindstate.cloud` | `minio-ingress` | `minio:9000` | TLS, 2GB body |
| `minio.preprodmindstate.cloud` | `minio-ingress` | `minio:9001` | TLS |

### UI Nginx ConfigMap (configmap-nginx.yaml)

The UI pod runs an embedded nginx that:
1. Serves the React SPA at `/`
2. Proxies `/ai/` → `ai-preprod:8000` (FastAPI backend)
3. Uses `sub_filter` to rewrite internal MinIO URLs to external `s3.preprodmindstate.cloud`
4. Injects a JavaScript patch to fix HTTP→HTTPS mixed content in fetch/XHR

**This is the biggest problem** — the UI container is tightly coupled to backend routing logic.

---

## Target State (Gateway API)

### New Resources

| Resource | Name | Purpose |
|----------|------|---------|
| GatewayClass | `envoy` | Selects Envoy Gateway as controller |
| Gateway | `mindstate-gateway` | Central entry point, 8 listeners (7 HTTPS + 1 HTTP redirect) |
| HTTPRoute | `http-to-https-redirect` | Redirects all HTTP to HTTPS |
| HTTPRoute | `ui-route` | Routes `/ai/` → AI backend, `/api/` → NestJS, `/` → UI |
| HTTPRoute | `superadmin-route` | Routes `/superadmin/*` with mTLS |
| HTTPRoute | `trial-route` | Trial hostname with rate limiting |
| HTTPRoute | `keycloak-auth-route` | `auth.preprodmindstate.cloud` → Keycloak |
| HTTPRoute | `keycloak-legacy-route` | `keycloak.preprodmindstate.cloud` → Keycloak |
| HTTPRoute | `minio-s3-route` | `s3.preprodmindstate.cloud` → MinIO S3 API |
| HTTPRoute | `minio-console-route` | `minio.preprodmindstate.cloud` → MinIO Console |
| EnvoyProxy | `hetzner-proxy-config` | Hetzner LB location annotation (in `envoy-gateway-system` ns) |
| SecurityPolicy | `superadmin-mtls` | **DISABLED** — mTLS not supported in Envoy Gateway v1.2.0 (TODO for v1.3+) |
| BackendTrafficPolicy | `trial-rate-limit` | 1 rps per IP for trial |
| BackendTrafficPolicy | `ai-backend-policy` | Long timeouts + retry for AI backend |
| ClientTrafficPolicy | `global-client-policy` | Request received timeout (3600s) |

### UI Nginx ConfigMap — Current State (Transition Period)

The `/ai/` proxy_pass is **retained** because DNS still routes through nginx-ingress:

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  include /etc/nginx/mime.types;

  # Retained during transition — remove after DNS cutover
  location /ai/ {
    proxy_pass http://ai-preprod.mindstate-preprod.svc.cluster.local:8000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    client_max_body_size 2048m;
  }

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

### Target UI Nginx ConfigMap (After DNS Cutover)

Once DNS points to Gateway IP, remove the `/ai/` proxy block:

```nginx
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

No more proxy. No more `sub_filter`. Pure static file server.

---

## File Mapping: Old → New

### New Files Created

| File | Purpose |
|------|---------|
| `preprod-api-gateway/Chart.yaml` | Helm chart metadata |
| `preprod-api-gateway/values.yaml` | All configurable values |
| `preprod-api-gateway/templates/gateway.yaml` | GatewayClass + Gateway (8 listeners) |
| `preprod-api-gateway/templates/httproute-redirect.yaml` | HTTP→HTTPS redirect |
| `preprod-api-gateway/templates/httproute-ui.yaml` | UI + AI + API routing |
| `preprod-api-gateway/templates/httproute-superadmin.yaml` | Superadmin routes |
| `preprod-api-gateway/templates/httproute-trial.yaml` | Trial rate-limited routes |
| `preprod-api-gateway/templates/httproute-keycloak.yaml` | Keycloak routes (both hostnames) |
| `preprod-api-gateway/templates/httproute-minio.yaml` | MinIO S3 + Console routes |
| `preprod-api-gateway/templates/security-policy.yaml` | mTLS for superadmin |
| `preprod-api-gateway/templates/traffic-policies.yaml` | Rate limiting + client policy |
| `preprod-api-gateway/templates/backend-policy-ai.yaml` | AI backend timeouts + retry |
| `preprod-api-gateway/templates/envoy-proxy.yaml` | Hetzner Cloud LB annotations for Envoy data-plane Service |

### Modified Files

| File | Change |
|------|--------|
| `preprod-charts/Chart.yaml` | Added `preprod-api-gateway`, `preprod-api`, `preprod-nexus` dependencies |
| `preprod-ui/templates/configmap-nginx.yaml` | Removed `sub_filter` and mixed-content JS hack. `/ai/` proxy_pass **retained** during transition (remove after DNS cutover). |

### Files to Remove (after migration verified)

| File | Replaced By |
|------|-------------|
| `preprod-ui/ingress-ui.yaml` | `httproute-ui.yaml` |
| `preprod-ui/ingress-ui-superadmin.yaml` | `httproute-superadmin.yaml` + `security-policy.yaml` |
| `preprod-ui/ingress-ui-trial.yaml` | `httproute-trial.yaml` + `traffic-policies.yaml` |
| `preprod-ui/templates/ingress-ui.yaml` | `httproute-ui.yaml` |
| `preprod-Keycloack/keycloak-auth-ingress.yaml` | `httproute-keycloak.yaml` |
| `preprod-Keycloack/keycloak-ingress.yaml` | `httproute-keycloak.yaml` |
| `preprod-MiniO/minio-ingress.yaml` | `httproute-minio.yaml` |

---

## Migration Steps

### Prerequisites

- Kubernetes cluster ≥ v1.27 (Gateway API v1 GA support)
- `kubectl` access with cluster-admin role
- Helm ≥ 3.12

### Phase 1: Install Envoy Gateway (Infrastructure)

> **CRITICAL:** Do NOT install Gateway API CRDs separately with `kubectl apply`.
> Let the Helm chart manage CRDs to avoid ownership conflicts.
> See [Error #1](#error-1-crd-ownership-conflicts) for details.

```bash
# Install Envoy Gateway (includes Gateway API CRDs automatically)
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace

# Wait for it to be ready (~60 seconds)
kubectl wait --for=condition=Available deployment/envoy-gateway \
  -n envoy-gateway-system --timeout=120s

# Verify CRDs are installed
kubectl get crd gateways.gateway.networking.k8s.io
kubectl get crd httproutes.gateway.networking.k8s.io
kubectl get crd gatewayclasses.gateway.networking.k8s.io
kubectl get crd backendtrafficpolicies.gateway.envoyproxy.io

# Verify Envoy Gateway is running
kubectl get pods -n envoy-gateway-system
```

If CRD conflicts occur (e.g., "already exists"), clean-uninstall everything first:

```bash
helm uninstall envoy-gateway -n envoy-gateway-system
kubectl delete crd gateways.gateway.networking.k8s.io httproutes.gateway.networking.k8s.io \
  gatewayclasses.gateway.networking.k8s.io referencegrants.gateway.networking.k8s.io \
  backendtrafficpolicies.gateway.envoyproxy.io clienttrafficpolicies.gateway.envoyproxy.io \
  securitypolicies.gateway.envoyproxy.io envoyproxies.gateway.envoyproxy.io
kubectl delete namespace envoy-gateway-system --ignore-not-found
sleep 30
# Then re-run the helm install command above
```

### Phase 2: Deploy Gateway Resources (Parallel with Nginx)

```bash
# 1. Update Helm chart dependencies
cd infra/preprod/preprod-charts
helm dependency update .

# 2. Deploy (this creates Gateway + HTTPRoutes but does NOT affect nginx-ingress yet)
helm upgrade --install mindstate-preprod . \
  -n mindstate-preprod \
  --wait

# 3. Verify Gateway is programmed
kubectl get gateway mindstate-gateway -n mindstate-preprod
# STATUS should show "Programmed: True"

# 4. Verify HTTPRoutes are accepted
kubectl get httproute -n mindstate-preprod
# All routes should show "Accepted: True"
```

### Phase 3: DNS Cutover

```bash
# 1. Get the Gateway's external IP/hostname
kubectl get gateway mindstate-gateway -n mindstate-preprod -o jsonpath='{.status.addresses[0].value}'

# 2. Update Cloudflare DNS records to point to the new Gateway IP:
#    ai.preprodmindstate.cloud      → <gateway-ip>
#    trial.preprodmindstate.cloud   → <gateway-ip>
#    auth.preprodmindstate.cloud    → <gateway-ip>
#    keycloak.preprodmindstate.cloud → <gateway-ip>
#    s3.preprodmindstate.cloud      → <gateway-ip>
#    minio.preprodmindstate.cloud   → <gateway-ip>

# 3. Verify with curl (bypass DNS cache)
curl -v --resolve ai.preprodmindstate.cloud:443:<gateway-ip> \
  https://ai.preprodmindstate.cloud/ai/api/health
```

### Phase 4: Verify & Clean Up

```bash
# 1. Run verification checklist (see below)

# 2. Remove old nginx Ingress resources
kubectl delete ingress ai-ingress ai-ingress-superadmin ui-ingress-trial \
  keycloak-auth-ingress keycloak-ingress minio-ingress \
  -n mindstate-preprod

# 3. (Optional) Uninstall nginx-ingress controller if no other namespaces use it
helm uninstall ingress-nginx -n ingress-nginx

# 4. Delete the deprecated YAML files from the repo (see "Files to Remove" section)
```

### Phase 5: MinIO URL Rewriting (Post-Migration)

The old nginx config used `sub_filter` to rewrite internal MinIO URLs in backend responses:

```
http://minio.mindstate-preprod.svc.cluster.local:9000 → https://s3.preprodmindstate.cloud
```

**Recommended fix:** Ensure the AI service uses the external MinIO URL. The secret already sets:
```yaml
MINIO_URL: s3.preprodmindstate.cloud
MINIO_SECURE: "true"
```

If any code path still generates internal URLs, fix it in the Python service rather than adding response body rewriting at the Gateway level.

---

## Rollback Plan

If issues are detected after DNS cutover:

```bash
# 1. Revert DNS records back to the nginx-ingress controller IP

# 2. Restore the old nginx ConfigMap (git revert the configmap-nginx.yaml change)
kubectl apply -f preprod-ui/templates/configmap-nginx.yaml

# 3. Restart UI pods to pick up the old config
kubectl rollout restart deployment ui-preprod -n mindstate-preprod

# 4. Verify old setup is working
curl -v https://ai.preprodmindstate.cloud/ai/api/health

# 5. Scale down/delete Gateway resources if needed
kubectl delete gateway mindstate-gateway -n mindstate-preprod
```

**The old Ingress resources remain in place until Phase 4**, so rollback is a simple DNS change.

---

## Verification Checklist

Run these checks after each migration phase:

### Routing Verification

| # | Test | Command | Expected |
|---|------|---------|----------|
| 1 | UI loads | `curl -s https://ai.preprodmindstate.cloud/ \| head -5` | HTML with `<div id="root">` |
| 2 | AI health | `curl -s https://ai.preprodmindstate.cloud/ai/api/health` | `{"status": "ok"}` |
| 3 | AI streaming | Open chat in UI, send message | SSE events stream correctly |
| 4 | File upload | Upload a document via UI | 200/201 response, file in MinIO |
| 5 | API health | `curl -s https://ai.preprodmindstate.cloud/api/health` | NestJS response |
| 6 | Trial UI | `curl -s https://trial.preprodmindstate.cloud/` | HTML (same UI) |
| 7 | Trial rate limit | `for i in {1..5}; do curl -o /dev/null -w "%{http_code}" https://trial.preprodmindstate.cloud/; done` | 429 after burst |
| 8 | Keycloak auth | `curl -s https://auth.preprodmindstate.cloud/realms/mindstate/.well-known/openid-configuration` | JSON with OIDC endpoints |
| 9 | Keycloak legacy | `curl -s https://keycloak.preprodmindstate.cloud/` | Keycloak welcome/redirect |
| 10 | MinIO S3 | `curl -s https://s3.preprodmindstate.cloud/minio/health/live` | `OK` or empty 200 |
| 11 | MinIO Console | `curl -s https://minio.preprodmindstate.cloud/` | MinIO Console HTML |
| 12 | HTTPS redirect | `curl -sI http://ai.preprodmindstate.cloud/` | 301 → https://... |
| 13 | Superadmin (no cert) | `curl -s https://ai.preprodmindstate.cloud/superadmin` | 403 or TLS handshake error |
| 14 | Superadmin (with cert) | `curl --cert admin.pem --key admin-key.pem https://ai.preprodmindstate.cloud/superadmin` | HTML |

### Gateway Status

```bash
# Gateway should be "Programmed"
kubectl get gateway mindstate-gateway -n mindstate-preprod -o wide

# All HTTPRoutes should be "Accepted"
kubectl get httproute -n mindstate-preprod

# Check for issues
kubectl describe gateway mindstate-gateway -n mindstate-preprod
kubectl get events -n mindstate-preprod --field-selector reason=ReconcileError
```

---

## FAQ & Troubleshooting

### Q: Can I run nginx-ingress and Gateway API side by side?

**Yes.** This is the recommended migration approach. Both controllers can coexist. Each watches its own CRDs (Ingress vs. Gateway/HTTPRoute). Traffic goes to whichever controller DNS resolves to.

### Q: What about WebSocket support for LLM streaming?

Gateway API handles WebSocket/SSE natively. The `BackendTrafficPolicy` (`ai-backend-policy`) and `ClientTrafficPolicy` (`global-client-policy`) ensure long-lived connections (3600s) for streaming responses. Do **NOT** add inline `timeouts` to HTTPRoute rules — this caused silent routing failures (see [Error #7](#error-7-inline-httproute-timeouts-cause-silent-failures)).

### Q: Why Envoy Gateway and not NGINX Gateway Fabric?

- Envoy Gateway is the CNCF reference implementation
- Native support for `SecurityPolicy`, `BackendTrafficPolicy`, `ClientTrafficPolicy` CRDs
- Better observability (Envoy metrics, OpenTelemetry)
- NGINX Gateway Fabric has fewer policy features

However, the HTTPRoute/Gateway resources are **implementation-agnostic**. Switching to another controller later only requires changing the `GatewayClass.controllerName`.

### Q: What happened to the `sub_filter` MinIO URL rewriting?

Removed. The AI service secret already uses the external MinIO URL:
```yaml
MINIO_URL: s3.preprodmindstate.cloud
MINIO_SECURE: "true"
```

If any code still generates internal `minio.mindstate-preprod.svc.cluster.local:9000` URLs, fix the code to use the `MINIO_URL` environment variable consistently.

### Q: What about the mixed-content JavaScript hack?

Removed. The Gateway enforces HTTPS redirect at the edge (HTTPRoute `http-to-https-redirect`), so all traffic is HTTPS. However, `X-Forwarded-Proto: https` is **NOT** set by Envoy automatically — it must be added as a `RequestHeaderModifier` filter on HTTPRoute rules that proxy to backends which generate redirects. See [Error #10](#error-10-mixed-content--fastapi-trailing-slash-redirect-uses-http) for details. Additionally, uvicorn must be configured to trust this header via `FORWARDED_ALLOW_IPS=*`.

### Q: My cert-manager certificates aren't being picked up

Cert-manager has native Gateway API support. Ensure:
1. The `cert-manager.io/cluster-issuer` annotation is on the Gateway
2. The `certificateRefs` in listeners match the cert-manager Certificate `secretName`
3. Your existing Certificate resources (in `preprod-Cert-Manager/`) continue to work unchanged

### Q: How do I debug routing issues?

```bash
# Check Gateway status
kubectl describe gateway mindstate-gateway -n mindstate-preprod

# Check HTTPRoute status
kubectl describe httproute ui-route -n mindstate-preprod

# Check Envoy proxy logs
kubectl logs -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway \
  -n envoy-gateway-system --tail=100

# Check Envoy config dump
kubectl port-forward -n envoy-gateway-system \
  deploy/envoy-mindstate-preprod-mindstate-gateway 19000:19000
curl localhost:19000/config_dump | jq .
```

---

## Appendix: Annotation Mapping

| Nginx Ingress Annotation | Gateway API Equivalent |
|--------------------------|----------------------|
| `nginx.ingress.kubernetes.io/ssl-redirect: "true"` | HTTPRoute `http-to-https-redirect` |
| `nginx.ingress.kubernetes.io/force-ssl-redirect: "true"` | Same as above |
| `nginx.ingress.kubernetes.io/backend-protocol: "HTTP"` | Default in Gateway API |
| `nginx.ingress.kubernetes.io/proxy-body-size: "2048m"` | `ClientTrafficPolicy` |
| `nginx.ingress.kubernetes.io/proxy-read-timeout: "3600"` | `BackendTrafficPolicy.timeout.http` (NOT inline HTTPRoute `timeouts`) |
| `nginx.ingress.kubernetes.io/proxy-send-timeout: "3600"` | `BackendTrafficPolicy.timeout.http` (NOT inline HTTPRoute `timeouts`) |
| `nginx.ingress.kubernetes.io/proxy-request-buffering: "off"` | Envoy default (streaming) |
| `nginx.ingress.kubernetes.io/limit-rps: "1"` | `BackendTrafficPolicy.rateLimit` |
| `nginx.ingress.kubernetes.io/auth-tls-secret` | `SecurityPolicy.tls.clientValidation` |
| `nginx.ingress.kubernetes.io/auth-tls-verify-client: "on"` | `SecurityPolicy.tls.clientValidation` |
| `nginx.ingress.kubernetes.io/auth-tls-match-cn` | Custom Envoy filter (or RBAC) |
| `cert-manager.io/cluster-issuer` | Same annotation on Gateway |

---

## Errors Encountered During Migration & Solutions

These are the actual errors encountered chronologically during the preprod migration, with the exact fixes applied. Each error maps to a commit on the `migration-gateway` branch.

---

### Error #1: CRD Ownership Conflicts

**Commit:** `4d36dbc8` → initial deploy  
**Symptom:** Helm install fails with errors like:
```
Error: rendered manifests contain a resource that already exists.
Unable to continue with install: CustomResourceDefinition "gateways.gateway.networking.k8s.io" in namespace "" exists and cannot be imported into the current release
```

**Cause:** Gateway API CRDs were installed separately with `kubectl apply -f standard-install.yaml`, then Envoy Gateway Helm chart also tries to install them. The two field managers conflict.

**Solution:** Do NOT install CRDs separately. Let the Envoy Gateway Helm chart manage them:
```bash
# Clean uninstall
helm uninstall envoy-gateway -n envoy-gateway-system
kubectl delete crd gateways.gateway.networking.k8s.io httproutes.gateway.networking.k8s.io \
  gatewayclasses.gateway.networking.k8s.io referencegrants.gateway.networking.k8s.io \
  backendtrafficpolicies.gateway.envoyproxy.io clienttrafficpolicies.gateway.envoyproxy.io \
  securitypolicies.gateway.envoyproxy.io envoyproxies.gateway.envoyproxy.io
kubectl delete namespace envoy-gateway-system --ignore-not-found
sleep 30

# Fresh install (Helm manages CRDs)
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 -n envoy-gateway-system --create-namespace
```

---

### Error #2: `retryOn` Schema Validation Failure

**Commit:** `f3f7e6e6`  
**Symptom:** `BackendTrafficPolicy` rejected by validation webhook:
```
Error: admission webhook "validate.gateway.envoyproxy.io" denied the request:
spec.retry.retryOn: Invalid value
```

**Cause:** Used `retryOn: ["gateway-error", "5xx"]` (string array format). Envoy Gateway v1.2.0 expects a map with `httpStatusCodes`.

**Wrong:**
```yaml
retry:
  retryOn:
    - "gateway-error"
    - "5xx"
```

**Fix:**
```yaml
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

---

### Error #3: Rate Limit `sourceCIDR.value` Required

**Commit:** `10c9a8e5`  
**Symptom:** `BackendTrafficPolicy` for trial rate limiting rejected:
```
spec.rateLimit.local.rules[0].clientSelectors[0].sourceCIDR.value: Required value
```

**Cause:** `sourceCIDR` was specified with only `type: Distinct` but the `value` field is required.

**Wrong:**
```yaml
clientSelectors:
  - sourceCIDR:
      type: Distinct
```

**Fix:**
```yaml
clientSelectors:
  - sourceCIDR:
      value: "0.0.0.0/0"
      type: Distinct
```

---

### Error #4: Unsupported `ClientTrafficPolicy` Fields

**Commit:** `4214d993`  
**Symptom:** `ClientTrafficPolicy` rejected by webhook:
```
unknown field "spec.http"
unknown field "spec.headers"
```

**Cause:** Tried to use `.spec.http` (for max request body size) and `.spec.headers.xForwardedFor` which don't exist in the Envoy Gateway v1.2.0 CRD schema.

**Wrong:**
```yaml
spec:
  http:
    maxRequestBodySize: "2048m"
  headers:
    xForwardedFor:
      numTrustedHops: 1
```

**Fix:** Use only supported fields in v1.2.0:
```yaml
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: mindstate-gateway
  timeout:
    http:
      requestReceivedTimeout: "3600s"
```

> **Note:** `maxRequestBodySize` and `xForwardedFor` require Envoy Gateway v1.3+.

---

### Error #5: SecurityPolicy `tls.clientValidation` Not Supported

**Commit:** `2bdd4296`  
**Symptom:** `SecurityPolicy` rejected:
```
unknown field "spec.tls"
```

**Cause:** Envoy Gateway v1.2.0 does not support `SecurityPolicy.spec.tls.clientValidation`. This requires v1.3+.

**Solution:** Disabled the SecurityPolicy entirely (commented out). The `/superadmin` routes work without mTLS enforcement. Re-enable when upgrading to Envoy Gateway v1.3+.

```yaml
# security-policy.yaml is now just comments with a TODO:
# TODO: Re-enable when migrating to Envoy Gateway v1.3+
```

---

### Error #6: Hetzner LoadBalancer IP Stays `<pending>`

**Commit:** `bdfb39df`  
**Symptom:** Gateway deployed but external IP never appears:
```
$ kubectl get gateway mindstate-gateway -n mindstate-preprod
NAME                 CLASS   ADDRESS   PROGRAMMED   AGE
mindstate-gateway    envoy   <none>    True         5m
```

The underlying `envoy-mindstate-preprod-mindstate-gateway` Service stays `<pending>`:
```
$ kubectl get svc -n envoy-gateway-system
NAME                                          TYPE           EXTERNAL-IP   
envoy-mindstate-preprod-mindstate-gateway     LoadBalancer   <pending>     
```

**Cause:** Hetzner Cloud Controller Manager requires a `load-balancer.hetzner.cloud/location` annotation on LoadBalancer Services. Envoy Gateway auto-creates the Service without this annotation.

**Solution:** Create an `EnvoyProxy` resource with the annotation, and reference it from the `GatewayClass`:

```yaml
# envoy-proxy.yaml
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
          load-balancer.hetzner.cloud/name: "mindstate-preprod-gateway"
          load-balancer.hetzner.cloud/use-private-ip: "true"
```

```yaml
# gateway.yaml - GatewayClass references the EnvoyProxy
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: envoy
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
  parametersRef:
    group: gateway.envoyproxy.io
    kind: EnvoyProxy
    name: hetzner-proxy-config
    namespace: envoy-gateway-system
```

After applying, the LB IP appeared within ~60 seconds: `46.225.42.139`.

---

### Error #7: Inline HTTPRoute `timeouts` Cause Silent Failures

**Commit:** `b97ab90c`  
**Symptom:** `/ai/*` requests hit the UI (nginx returns 405) instead of routing to the AI backend. No errors in Envoy logs.

**Cause:** Adding `timeouts` directly in HTTPRoute rules:
```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /ai/
    backendRefs:
      - name: ai-preprod
        port: 8000
    timeouts:                    # ← THIS CAUSES THE RULE TO BE SILENTLY SKIPPED
      request: "3600s"
      backendRequest: "3600s"
```

Envoy Gateway v1.2.0 processes the rule but the `timeouts` field causes a schema validation issue at the xDS level, making the rule ineffective. Traffic falls through to the catch-all `/` rule → UI pod → nginx → 405.

**Solution:** Remove inline `timeouts` from all HTTPRoute rules. Use `BackendTrafficPolicy` for timeouts instead:
```yaml
# backend-policy-ai.yaml targets the HTTPRoute
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: ai-backend-policy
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
```

---

### Error #8: DNS Routes Through Cloudflare, Not Gateway

**Commit:** `68e174f5`  
**Symptom:** After deploying the Gateway and simplifying the UI nginx (removed `/ai/` proxy_pass), `/ai/*` requests returned 405 errors. But the Gateway was programmed correctly.

**Cause:** DNS for `ai.preprodmindstate.cloud` resolves to **Cloudflare proxy IPs** (`104.21.41.129`, `172.67.165.1`), which forward to the **old nginx-ingress** IP (`91.98.1.41`), NOT the new Gateway (`46.225.42.139`).

Traffic flow was: Browser → Cloudflare → nginx-ingress → UI pod (which no longer had proxy_pass) → 405.

**Solution:** Restored the `/ai/` proxy_pass in the UI nginx ConfigMap:
```bash
# Restore the proxy_pass
kubectl apply -f preprod-ui/templates/configmap-nginx.yaml
kubectl rollout restart deployment ui-preprod -n mindstate-preprod
```

**Root fix:** Update Cloudflare DNS to point to the Gateway IP (`46.225.42.139`). Until then, keep the proxy_pass.

> **Important:** On Hetzner, you cannot curl the Gateway IP from within the same cluster (returns `000`). This is hairpin NAT — Hetzner LBs don't route traffic back to the same network. Always test from an external machine.

---

### Error #9: Helm Three-Way Merge Won't Update ConfigMaps

**Symptom:** After running `helm upgrade`, the ConfigMap on the cluster doesn't match the template. `kubectl get configmap ui-nginx -o yaml` shows the old content.

**Cause:** If a ConfigMap was previously applied with `kubectl apply` (different field manager), Helm's three-way merge detects no change in the "last-applied" annotation and skips the update.

**Solution:**
```bash
# Delete the ConfigMap, then let Helm recreate it
kubectl delete configmap ui-nginx -n mindstate-preprod
helm upgrade --install mindstate-preprod . -n mindstate-preprod
kubectl rollout restart deployment ui-preprod -n mindstate-preprod
```

---

### Summary: Migration Commit History

| # | Commit | Fix Description |
|---|--------|----------------|
| 1 | `4d36dbc8` | Initial migration (nginx → Gateway API) |
| 2 | `f3f7e6e6` | Fix `retryOn` schema (use `httpStatusCodes` map) |
| 3 | `10c9a8e5` | Add required `sourceCIDR.value` for rate limit |
| 4 | `4214d993` | Remove unsupported `ClientTrafficPolicy` fields |
| 5 | `2bdd4296` | Disable SecurityPolicy mTLS (unsupported in v1.2.0) |
| 6 | `bdfb39df` | Add Hetzner LB annotations via EnvoyProxy |
| 7 | `b97ab90c` | Remove inline HTTPRoute timeouts (use BackendTrafficPolicy) |
| 8 | `68e174f5` | Restore nginx `/ai/` proxy_pass (DNS still on nginx-ingress) |
| 9 | `9c96df7b` | Add `X-Forwarded-Proto: https` filter to AI HTTPRoute |
| 10 | `d137f088` | Add `FORWARDED_ALLOW_IPS=*` env var to AI deployment |

---

### Error #10: Mixed Content — FastAPI Trailing-Slash Redirect Uses `http://`

**Commits:** `9c96df7b`, `d137f088`  
**Symptom:** Browser console shows mixed content errors blocking `/ai/conversations` requests:
```
Mixed Content: The page at 'https://ai.preprodmindstate.cloud/' was loaded over HTTPS,
but requested an insecure XMLHttpRequest endpoint
'http://ai.preprodmindstate.cloud/ai/conversations/?user_id=...&limit=100&workspace_id=...'
This request has been blocked; the content must be served over HTTPS.
```

The browser Network tab shows a `307 Temporary Redirect` with:
```
location: http://ai.preprodmindstate.cloud/ai/conversations/?user_id=...
```

Other API calls (`/users`, `/llms`, `/workspaces`) work fine — only endpoints with a trailing-slash mismatch are affected.

**Cause:** Two factors combine to produce this bug:

1. **FastAPI trailing-slash redirect:** The backend route is defined as `@router.get("/")` on a router with `prefix="/conversations"`, making the canonical path `/ai/conversations/` (with trailing slash). The frontend calls `/ai/conversations` (no trailing slash). FastAPI auto-redirects with a **307** to add the trailing slash.

2. **Envoy terminates TLS:** The Gateway terminates TLS and forwards plain HTTP to the AI backend on port 8000. FastAPI sees `http://` as the request scheme and generates the redirect `Location` header with `http://` instead of `https://`. The browser blocks this as mixed content.

**Why other endpoints are not affected:** Routes like `/users/{userId}`, `/workspaces/default`, `/llms` match exactly without any trailing-slash mismatch, so FastAPI never issues a redirect.

**How to diagnose:**

```bash
# 1. Check browser DevTools Network tab — filter for the failing endpoint
#    Look for 307 status code and Location header starting with http://

# 2. Verify the redirect from inside the cluster (will show 401 if auth middleware
#    blocks before redirect, but confirms the route exists):
kubectl exec -it <ai-pod> -n mindstate-preprod -- \
  curl -v 'http://localhost:8000/ai/conversations?user_id=test' 2>&1 | head -20

# 3. Verify VITE_AI_URL is correctly baked as https:// in the UI JS bundle:
kubectl exec -it <ui-pod> -n mindstate-preprod -- \
  sh -c "grep -o 'http[s]*://[a-zA-Z0-9.]*preprodmindstate[a-zA-Z./]*' /usr/share/nginx/html/assets/*.js"

# 4. Check if X-Forwarded-Proto filter is applied on the HTTPRoute:
kubectl get httproute ui-route -n mindstate-preprod -o yaml | grep -A8 filters
```

**Solution (two parts, both required):**

**Part 1 — HTTPRoute filter (infra):** Add a `RequestHeaderModifier` filter to the AI backend rule in `httproute-ui.yaml` so Envoy passes `X-Forwarded-Proto: https` to FastAPI:

```yaml
# infra/preprod/preprod-charts/preprod-api-gateway/templates/httproute-ui.yaml
    - matches:
        - path:
            type: PathPrefix
            value: /ai/
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Forwarded-Proto
                value: https
      backendRefs:
        - name: ai-preprod
          port: 8000
```

Apply:
```bash
helm template preprod-api-gateway infra/preprod/preprod-charts/preprod-api-gateway \
  | kubectl apply -f -
```

**Part 2 — Uvicorn env var (infra):** By default, uvicorn only trusts proxy headers from `127.0.0.1`. Since Envoy sends traffic from a different pod IP, uvicorn ignores the `X-Forwarded-Proto` header. Add the `FORWARDED_ALLOW_IPS` environment variable to the AI deployment:

```yaml
# infra/preprod/preprod-charts/preprod-ai/templates/deployment.yaml
          env:
            - name: FORWARDED_ALLOW_IPS
              value: "*"
```

Apply:
```bash
helm template preprod-ai infra/preprod/preprod-charts/preprod-ai -n mindstate-preprod \
  | kubectl apply -f -
kubectl rollout status deployment/ai-preprod -n mindstate-preprod
```

Verify:
```bash
# Confirm env var is set
kubectl exec -it $(kubectl get pod -n mindstate-preprod -l app=ai-preprod -o name) \
  -n mindstate-preprod -- env | grep FORWARDED
# Expected: FORWARDED_ALLOW_IPS=*

# Confirm filter is applied
kubectl get httproute ui-route -n mindstate-preprod -o yaml | grep -A8 filters
# Expected: X-Forwarded-Proto: https
```

**Long-term fix (dev team):** To prevent this class of bug entirely, the dev team should also apply these code changes:

1. `ai/src/main.py` — Add `redirect_slashes=False` to the `FastAPI()` constructor to disable automatic trailing-slash redirects
2. `ai/Dockerfile` — Add `--proxy-headers --forwarded-allow-ips='*'` to the uvicorn command so the env var is no longer needed
3. Change `@router.get("/")` to `@router.get("")` in route definitions that use bare `"/"` (e.g., `conversations.py`, `agents.py`, `clients.py`, `usage.py`, `embed.py`)
