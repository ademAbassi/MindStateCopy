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
- Move `/ai/` backend proxy from nginx ConfigMap to Gateway-level routing
- Add structured rate limiting via `BackendTrafficPolicy`
- Add mTLS enforcement via `SecurityPolicy`
- Simplify the UI container (pure static file server)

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
    │ Pure SPA    │  (no more proxy!)
    │ (static)    │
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
| SecurityPolicy | `superadmin-mtls` | Client certificate validation for superadmin |
| BackendTrafficPolicy | `trial-rate-limit` | 1 rps per IP for trial |
| BackendTrafficPolicy | `ai-backend-policy` | Long timeouts + retry for AI backend |
| ClientTrafficPolicy | `global-client-policy` | X-Forwarded-For trust, HTTP/1.1 trailers |

### Simplified UI Nginx ConfigMap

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
  }

  location ~* \.(js|css|png|jpg|...)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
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

### Modified Files

| File | Change |
|------|--------|
| `preprod-charts/Chart.yaml` | Added `preprod-api-gateway` dependency |
| `preprod-ui/templates/configmap-nginx.yaml` | Removed `/ai/` proxy, `sub_filter`, mixed-content JS hack. Now pure SPA server. |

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

```bash
# 1. Install Gateway API CRDs
kubectl apply -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.2.0/standard-install.yaml

# 2. Install Envoy Gateway
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace

# 3. Verify CRDs are installed
kubectl get crd gateways.gateway.networking.k8s.io
kubectl get crd httproutes.gateway.networking.k8s.io
kubectl get crd gatewayclasses.gateway.networking.k8s.io

# 4. Verify Envoy Gateway is running
kubectl get pods -n envoy-gateway-system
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

Gateway API handles WebSocket/SSE natively. The `timeouts` in `httproute-ui.yaml` and `backend-policy-ai.yaml` ensure long-lived connections (3600s) for streaming responses.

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

Removed. The Gateway enforces HTTPS redirect at the edge (HTTPRoute `http-to-https-redirect`), so all traffic is HTTPS. The `X-Forwarded-Proto: https` header is set by Envoy automatically, so backend-generated URLs will be HTTPS.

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
| `nginx.ingress.kubernetes.io/proxy-read-timeout: "3600"` | HTTPRoute `timeouts.request` |
| `nginx.ingress.kubernetes.io/proxy-send-timeout: "3600"` | HTTPRoute `timeouts.backendRequest` |
| `nginx.ingress.kubernetes.io/proxy-request-buffering: "off"` | Envoy default (streaming) |
| `nginx.ingress.kubernetes.io/limit-rps: "1"` | `BackendTrafficPolicy.rateLimit` |
| `nginx.ingress.kubernetes.io/auth-tls-secret` | `SecurityPolicy.tls.clientValidation` |
| `nginx.ingress.kubernetes.io/auth-tls-verify-client: "on"` | `SecurityPolicy.tls.clientValidation` |
| `nginx.ingress.kubernetes.io/auth-tls-match-cn` | Custom Envoy filter (or RBAC) |
| `cert-manager.io/cluster-issuer` | Same annotation on Gateway |
