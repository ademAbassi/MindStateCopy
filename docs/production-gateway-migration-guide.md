# Production: Nginx Ingress -> Gateway API Migration

**Date:** March 2026  
**Server:** Hetzner dedicated server (`148.251.237.171`), single-node K8s v1.35.0  
**Namespace:** `mindstate-ai`  
**Domain:** `*.mindstate.tech` (GoDaddy DNS, direct A records)  
**Deployment:** ArgoCD auto-sync from `develop` branch, path `infra/k8s/charts`

---

## Server Profile (Discovered)

```
Node:             ubuntu-2404-noble-amd64-base (single control-plane)
IP:               148.251.237.171
K8s:              v1.35.0
Runtime:          containerd 1.7.28
LB:               MetalLB — single IP pool 148.251.237.171/32 (1 IP, fully allocated)
Nginx-Ingress:    148.251.237.171:80,443 (LoadBalancer via MetalLB)
DNS:              All *.mindstate.tech -> 148.251.237.171 (GoDaddy, direct A records)
ArgoCD:           Auto-sync + selfHeal + prune from develop branch
Cert-Manager:     v1.19.3 with GoDaddy DNS-01 webhook
```

### Services in mindstate-ai

| Service | Port | Deployment | Status |
|---------|------|------------|--------|
| `ai` | 8000 | `ai` (1/1) | Running |
| `ui` | 80 | `ui` (1/1) | Running |
| `keycloak` | 8080 | `keycloak` (1/1) | Running |
| `minio` | 9000, 9001 | `minio` (1/1) | Running |
| `postgres` | 5432 | `postgres` (1/1) | Running |
| `qdrant` | 6333 | `qdrant` (1/1) | Running |

No NestJS `api` service exists in production (only in preprod).

### Current Ingress Resources

| Ingress | Host | Backend | Namespace |
|---------|------|---------|-----------|
| `ai-ingress` | `ai.mindstate.tech` | `ui:80` | `mindstate-ai` |
| `keycloak-auth-ingress` | `auth.mindstate.tech` | `keycloak:8080` | `mindstate-ai` |
| `keycloak-ingress` | `keycloak.mindstate.tech` | `keycloak:8080` | `mindstate-ai` |
| `minio-ingress` | `s3.mindstate.tech`, `minio.mindstate.tech` | `minio:9000`, `minio:9001` | `mindstate-ai` |
| `argocd-server-ingress` | `argocd.mindstate.tech` | `argocd-server:80` | `argocd` |
| `ocr-app` | `ocrayet2.preprodmindstate.cloud` | `ocr-app:80` | `llm-models` |

### TLS Secrets

| Secret | Certificate | Namespace | Status |
|--------|------------|-----------|--------|
| `ai-tls-secret` | `ai-tls` | `mindstate-ai` | Ready |
| `keycloak-subdomain-tls-secret` | `keycloak-subdomain-tls` | `mindstate-ai` | Ready |
| `keycloak-tls-secret` | `keycloak-tls` | `mindstate-ai` | Ready |
| `minio-tls-secret` | `minio-tls` | `mindstate-ai` | Ready |
| `ui-tls-secret` | `ui-tls` | `mindstate-ai` | Ready |
| `argo-tls-secret` | — | `argocd` | Ready |
| `ocr-tls-secret` | — | `llm-models` | Ready |

### Cross-Namespace Services

| Service | Port | Namespace | Host |
|---------|------|-----------|------|
| `argocd-server` | 80 | `argocd` | `argocd.mindstate.tech` |
| `ocr-app` | 80 | `llm-models` | `ocrayet2.preprodmindstate.cloud` |

These require **ReferenceGrants** because the Gateway is in `mindstate-ai` but the backend Services and TLS secrets are in other namespaces.

### UI Nginx ConfigMap (Currently Running)

The UI pod runs nginx with:
- Mixed-content JS injection hack (`sub_filter` on `</head>`)
- `/ai/` proxy_pass to `ai.mindstate-ai.svc.cluster.local:8000`
- `sub_filter` to rewrite MinIO internal URLs to `s3.mindstate.tech`
- `proxy_redirect http:// https://;`
- `X-Forwarded-Proto: https` (hardcoded in proxy_set_header)

### ArgoCD Configuration

```
Application:     mindstate-cluster
Repo:            https://github.com/MindStateAI/app.git
Branch:          develop
Path:            infra/k8s/charts
Sync:            automated (selfHeal=true, prune=true)
Destination:     mindstate-ai namespace
Sync Options:    ServerSideApply, Replace, PruneLast, CreateNamespace
```

**This means:** All changes to `infra/k8s/charts` on `develop` branch auto-deploy. Manual `kubectl apply` will be reverted by selfHeal. Resources not in git will be pruned.

---

## Migration Strategy

### The Single-IP Constraint

MetalLB has one IP (`148.251.237.171/32`), already assigned to nginx-ingress on ports 80/443. Envoy Gateway also needs a LoadBalancer on ports 80/443.

**They cannot coexist on the same IP and ports.**

### The Plan

```
Phase 1: Install Envoy Gateway controller        (manual helm — outside ArgoCD scope)
Phase 2: Add api-gateway chart to git             (ArgoCD auto-syncs Gateway + HTTPRoutes)
         Includes ArgoCD + OCR cross-ns routes    (ReferenceGrants for TLS secrets)
         Gateway stays in Pending state           (no IP available — this is expected)
         Verify routes are Accepted               (they work even without external IP)
Phase 3: Test internally via port-forward         (confirm all 8 routes work before swap)
Phase 4: Swap — delete ingresses + nginx-ingress  (frees the IP)
         Envoy Gateway gets 148.251.237.171       (MetalLB assigns it automatically)
         ~30 seconds downtime                     (time for MetalLB to reassign)
Phase 5: Verify everything externally             (curl all 8 hostnames, browser test)
Phase 6: Simplify UI nginx ConfigMap              (remove /ai/ proxy, sub_filter hacks)
Phase 7: Cleanup                                  (delete ingress-nginx namespace)
```

### Important: ArgoCD Manages the App Resources

| What | How It's Deployed |
|------|------------------|
| Envoy Gateway controller (CRDs, controller pod) | **Manual** helm install in `envoy-gateway-system` — outside ArgoCD scope |
| GatewayClass | **Manual** kubectl apply — cluster-scoped, outside ArgoCD scope |
| Gateway, HTTPRoutes, Policies | **ArgoCD** — via `api-gateway` subchart in `infra/k8s/charts` |
| AI deployment `FORWARDED_ALLOW_IPS` env var | **ArgoCD** — modify `infra/k8s/charts/ai/templates/deployment.yaml` |
| UI nginx ConfigMap changes | **ArgoCD** — modify `infra/k8s/charts/ui/templates/configmap-nginx.yaml` |
| Delete old Ingress files | **ArgoCD** — remove files from git, prune deletes them |

---

## Phase 1: Install Envoy Gateway Controller

This installs the Envoy Gateway control plane in `envoy-gateway-system`. ArgoCD doesn't manage this namespace.

```bash
# Install Envoy Gateway (includes Gateway API CRDs)
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace

# Wait for ready
kubectl wait --for=condition=Available deployment/envoy-gateway \
  -n envoy-gateway-system --timeout=120s

# Verify
kubectl get pods -n envoy-gateway-system
kubectl get crd | grep gateway
```

**Expected:**
```
NAME                              READY   STATUS    RESTARTS   AGE
envoy-gateway-xxxx-xxxx          1/1     Running   0          60s
```

And CRDs like `gateways.gateway.networking.k8s.io`, `httproutes.gateway.networking.k8s.io`, etc.

**If CRD conflicts occur** (shouldn't since no Gateway API exists yet):
```bash
helm uninstall envoy-gateway -n envoy-gateway-system
kubectl delete crd gateways.gateway.networking.k8s.io httproutes.gateway.networking.k8s.io \
  gatewayclasses.gateway.networking.k8s.io referencegrants.gateway.networking.k8s.io \
  backendtrafficpolicies.gateway.envoyproxy.io clienttrafficpolicies.gateway.envoyproxy.io \
  securitypolicies.gateway.envoyproxy.io envoyproxies.gateway.envoyproxy.io
kubectl delete namespace envoy-gateway-system --ignore-not-found
sleep 30
# Retry the helm install above
```

### Create GatewayClass (Cluster-Scoped)

GatewayClass is cluster-scoped and references an EnvoyProxy config. Since the Envoy data-plane Service needs MetalLB (not Hetzner Cloud LB), we configure it to use a plain `LoadBalancer` type:

```bash
cat <<'EOF' | kubectl apply -f -
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: metallb-proxy-config
  namespace: envoy-gateway-system
spec:
  provider:
    type: Kubernetes
    kubernetes:
      envoyService:
        type: LoadBalancer
---
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: envoy
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
  parametersRef:
    group: gateway.envoyproxy.io
    kind: EnvoyProxy
    name: metallb-proxy-config
    namespace: envoy-gateway-system
EOF

# Verify
kubectl get gatewayclass
```

**Expected:** GatewayClass `envoy` with status `Accepted: True`.

**Checkpoint:** Send me the output of:
```bash
kubectl get pods -n envoy-gateway-system
kubectl get gatewayclass
kubectl get crd | grep gateway
```

---

## Phase 2: Add API Gateway Chart to Git

These changes go into the `develop` branch. ArgoCD will auto-sync them.

### 2.1 Create the api-gateway subchart

Create directory: `infra/k8s/charts/api-gateway/templates/`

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
  argocd: argocd.mindstate.tech
  ocr: ocrayet2.preprodmindstate.cloud

tls:
  ai:
    secretName: ai-tls-secret
  keycloak:
    secretName: keycloak-subdomain-tls-secret
  keycloakLegacy:
    secretName: keycloak-tls-secret
  minio:
    secretName: minio-tls-secret
  argocd:
    secretName: argo-tls-secret        # in argocd namespace — needs ReferenceGrant
  ocr:
    secretName: ocr-tls-secret         # in llm-models namespace — needs ReferenceGrant

services:
  ui:
    name: ui
    port: 80
  ai:
    name: ai
    port: 8000
  keycloak:
    name: keycloak
    port: 8080
  minioS3:
    name: minio
    port: 9000
  minioConsole:
    name: minio
    port: 9001
  argocd:
    name: argocd-server
    port: 80
    namespace: argocd
  ocr:
    name: ocr-app
    port: 80
    namespace: llm-models

certManager:
  clusterIssuer: mindstate-letsencrypt-prod

# OCR uses a different cluster-issuer
ocrCertManager:
  clusterIssuer: letsencrypt-prod
```

#### `infra/k8s/charts/api-gateway/templates/gateway.yaml`

```yaml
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
    # ── HTTP -> HTTPS redirect (all hosts) ──
    - name: http-redirect
      port: 80
      protocol: HTTP
      allowedRoutes:
        namespaces:
          from: Same

    # ── ai.mindstate.tech ──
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

    # ── auth.mindstate.tech ──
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

    # ── keycloak.mindstate.tech ──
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

    # ── s3.mindstate.tech ──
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

    # ── minio.mindstate.tech ──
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

    # ── argocd.mindstate.tech ──
    # TLS secret is in argocd namespace — requires ReferenceGrant
    - name: https-argocd
      hostname: {{ .Values.hosts.argocd }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.argocd.secretName }}
            namespace: argocd
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              gateway-access: "true"

    # ── ocrayet2.preprodmindstate.cloud ──
    # TLS secret is in llm-models namespace — requires ReferenceGrant
    - name: https-ocr
      hostname: {{ .Values.hosts.ocr }}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: {{ .Values.tls.ocr.secretName }}
            namespace: llm-models
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              gateway-access: "true"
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
    # ── AI Backend (FastAPI) ──
    # X-Forwarded-Proto: https is REQUIRED — Envoy does NOT set it automatically.
    # Without it, FastAPI trailing-slash redirects use http:// -> mixed content error.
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
        - name: {{ .Values.services.ai.name }}
          port: {{ .Values.services.ai.port }}

    # ── React UI (SPA fallback) ──
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.ui.name }}
          port: {{ .Values.services.ui.port }}
```

Note: No `/api/` rule — NestJS `api` service does not exist in production.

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

#### `infra/k8s/charts/api-gateway/templates/httproute-argocd.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: argocd-route
  namespace: argocd
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      namespace: {{ .Values.gateway.namespace }}
      sectionName: https-argocd
  hostnames:
    - {{ .Values.hosts.argocd }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.argocd.name }}
          port: {{ .Values.services.argocd.port }}
```

#### `infra/k8s/charts/api-gateway/templates/httproute-ocr.yaml`

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ocr-route
  namespace: llm-models
spec:
  parentRefs:
    - name: {{ .Values.gateway.name }}
      namespace: {{ .Values.gateway.namespace }}
      sectionName: https-ocr
  hostnames:
    - {{ .Values.hosts.ocr }}
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: {{ .Values.services.ocr.name }}
          port: {{ .Values.services.ocr.port }}
```

#### `infra/k8s/charts/api-gateway/templates/reference-grants.yaml`

These allow the Gateway in `mindstate-ai` to reference TLS secrets and Services in other namespaces.

```yaml
# Allow Gateway to use argo-tls-secret from argocd namespace
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata:
  name: allow-gateway-tls
  namespace: argocd
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: Gateway
      namespace: {{ .Values.gateway.namespace }}
  to:
    - group: ""
      kind: Secret
---
# Allow HTTPRoute in argocd to reference Services in argocd (implicit, but explicit is safer)
# Also allow Gateway to read the secret
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata:
  name: allow-gateway-tls
  namespace: llm-models
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: Gateway
      namespace: {{ .Values.gateway.namespace }}
  to:
    - group: ""
      kind: Secret
```

#### `infra/k8s/charts/api-gateway/templates/namespace-labels.yaml`

The Gateway listeners for ArgoCD and OCR use `allowedRoutes.namespaces.from: Selector` with label `gateway-access: "true"`. We need to label those namespaces:

```yaml
# NOTE: This file is for reference only.
# Namespace labels must be applied manually since ArgoCD manages mindstate-ai namespace,
# not argocd or llm-models.
#
# Run on the server:
#   kubectl label namespace argocd gateway-access=true
#   kubectl label namespace llm-models gateway-access=true
```

#### `infra/k8s/charts/api-gateway/templates/backend-policy-ocr.yaml`

OCR needs longer timeouts for document processing (600s connect/read/send in the original ingress):

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: ocr-backend-policy
  namespace: llm-models
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: ocr-route
  timeout:
    tcp:
      connectTimeout: 600s
    http:
      connectionIdleTimeout: 600s
      maxConnectionDuration: 600s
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

### 2.2 Add FORWARDED_ALLOW_IPS to AI Deployment

Modify `infra/k8s/charts/ai/templates/deployment.yaml` — add the env var so uvicorn trusts `X-Forwarded-Proto` from Envoy:

```yaml
      containers:
        - name: ai
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - containerPort: 8000
              name: http
              protocol: TCP
          env:
            - name: FORWARDED_ALLOW_IPS
              value: "*"
          envFrom:
            - secretRef:
                name: {{ .Values.secrets.env.name }}
```

### 2.3 Add api-gateway Dependency to Umbrella Chart

Modify `infra/k8s/charts/Chart.yaml`:

```yaml
dependencies:
  # ... existing deps ...
  - name: api-gateway
    version: 1.0.0
    repository: file://./api-gateway
```

### 2.4 Label Namespaces for Cross-Namespace Routes

**Run on the server** (these are namespace-level labels, not managed by ArgoCD):

```bash
kubectl label namespace argocd gateway-access=true
kubectl label namespace llm-models gateway-access=true
```

### 2.5 Push to develop

```bash
# From your local machine (where you have git access)
git checkout develop
git add infra/k8s/charts/api-gateway/
git add infra/k8s/charts/Chart.yaml
git add infra/k8s/charts/ai/templates/deployment.yaml
git commit -m "Add Gateway API chart + FORWARDED_ALLOW_IPS for prod migration

Includes:
- Gateway with 8 HTTPS listeners + HTTP redirect
- HTTPRoutes: ui, keycloak, minio, argocd, ocr
- X-Forwarded-Proto filter on AI route (preprod Error #10 fix)
- FORWARDED_ALLOW_IPS=* on AI deployment
- ReferenceGrants for cross-namespace TLS secrets (argocd, llm-models)
- BackendTrafficPolicy for AI (3600s) and OCR (600s) timeouts
- ClientTrafficPolicy for global 3600s request timeout"
git push origin develop
```

ArgoCD will auto-sync. The Gateway will be created but its Envoy data-plane Service will stay `<pending>` because nginx-ingress holds the only MetalLB IP. **This is expected.**

> **Note:** ArgoCD only manages `mindstate-ai` namespace. The HTTPRoutes and ReferenceGrants in `argocd` and `llm-models` namespaces will be created by ArgoCD if it has permission, but may need manual apply if ArgoCD's destination namespace is restricted. We'll check this in the verification step.

### 2.6 Verify on the server

Wait ~2 minutes for ArgoCD sync, then:

```bash
# Check ArgoCD synced
kubectl get application mindstate-cluster -n argocd -o jsonpath='{.status.sync.status}'

# Gateway exists but no IP (expected — nginx holds the IP)
kubectl get gateway mindstate-gateway -n mindstate-ai

# All routes should be Accepted (mindstate-ai, argocd, llm-models)
kubectl get httproute -n mindstate-ai
kubectl get httproute -n argocd
kubectl get httproute -n llm-models

# ReferenceGrants exist
kubectl get referencegrant -n argocd
kubectl get referencegrant -n llm-models

# Policies
kubectl get backendtrafficpolicy -n mindstate-ai
kubectl get backendtrafficpolicy -n llm-models
kubectl get clienttrafficpolicy -n mindstate-ai

# AI deployment has FORWARDED_ALLOW_IPS
kubectl get deployment ai -n mindstate-ai -o yaml | grep -A2 FORWARDED

# Namespace labels
kubectl get namespace argocd --show-labels | grep gateway-access
kubectl get namespace llm-models --show-labels | grep gateway-access

# Envoy data-plane service is Pending (expected)
kubectl get svc -n envoy-gateway-system | grep mindstate
```

**If ArgoCD didn't create resources in argocd/llm-models namespaces** (because its destination is only `mindstate-ai`), apply them manually:

```bash
# Only if kubectl get httproute -n argocd shows nothing:
helm template api-gateway infra/k8s/charts/api-gateway | kubectl apply -f -
```

**Checkpoint:** Send me the output of all the above commands.

---

## Phase 3: Test Internally via Port-Forward

Even without an external IP, we can test the Gateway routing internally:

```bash
# Find the Envoy proxy pod
kubectl get pods -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway

# Port-forward HTTPS (443 -> local 8443)
kubectl port-forward -n envoy-gateway-system \
  svc/envoy-mindstate-ai-mindstate-gateway 8443:443 &

# Test each route (use --resolve to send the right Host header)
# UI
curl -sk --resolve ai.mindstate.tech:8443:127.0.0.1 https://ai.mindstate.tech:8443/ | head -5

# AI health
curl -sk --resolve ai.mindstate.tech:8443:127.0.0.1 https://ai.mindstate.tech:8443/ai/api/health

# Keycloak auth
curl -sk --resolve auth.mindstate.tech:8443:127.0.0.1 https://auth.mindstate.tech:8443/realms/mindstate/.well-known/openid-configuration | head -3

# Keycloak legacy
curl -sk --resolve keycloak.mindstate.tech:8443:127.0.0.1 https://keycloak.mindstate.tech:8443/ -w "\nHTTP: %{http_code}\n"

# MinIO S3
curl -sk --resolve s3.mindstate.tech:8443:127.0.0.1 https://s3.mindstate.tech:8443/minio/health/live

# MinIO Console
curl -sk --resolve minio.mindstate.tech:8443:127.0.0.1 https://minio.mindstate.tech:8443/ | head -5

# ArgoCD
curl -sk --resolve argocd.mindstate.tech:8443:127.0.0.1 https://argocd.mindstate.tech:8443/ -w "\nHTTP: %{http_code}\n"

# OCR
curl -sk --resolve ocrayet2.preprodmindstate.cloud:8443:127.0.0.1 https://ocrayet2.preprodmindstate.cloud:8443/ -w "\nHTTP: %{http_code}\n"

# HTTP -> HTTPS redirect (port-forward HTTP too)
kubectl port-forward -n envoy-gateway-system \
  svc/envoy-mindstate-ai-mindstate-gateway 8080:80 &
curl -sI --resolve ai.mindstate.tech:8080:127.0.0.1 http://ai.mindstate.tech:8080/ | grep Location

# Kill port-forwards when done
kill %1 %2 2>/dev/null
```

**Checkpoint:** Send me the output. If all routes work, we're ready for the swap.

---

## Phase 4: The Swap (~30 Seconds Downtime)

This is the critical step. We delete nginx-ingress to free the MetalLB IP, and Envoy Gateway picks it up.

### Pre-Swap Checklist

Before proceeding, confirm:
- [ ] Phase 3 port-forward tests all passed
- [ ] You have SSH access to the server (in case something goes wrong)
- [ ] You know the ArgoCD admin password (to pause sync if needed)
- [ ] It's a low-traffic window

### 4.1 Verify ArgoCD Won't Recreate Nginx-Ingress

ArgoCD manages `mindstate-ai` namespace resources, NOT `ingress-nginx` namespace. The `ingress-nginx` helm release is separate. Confirm:

```bash
# This should NOT show ingress-nginx
kubectl get application -n argocd -o jsonpath='{range .items[*]}{.metadata.name}{" -> "}{.spec.source.path}{"\n"}{end}'
```

If ArgoCD does NOT manage ingress-nginx (expected), we can safely uninstall it.

### 4.2 Delete Nginx Ingress Resources

The Ingress resources in `mindstate-ai` ARE managed by ArgoCD. We remove them from git so ArgoCD prunes them.

The ArgoCD and OCR ingresses are NOT managed by this ArgoCD app (different namespaces), so we delete them manually.

**On your local machine, push a commit that removes the ingress files:**

```bash
git checkout develop
git rm infra/k8s/charts/ui/ingress-ui.yaml
git rm infra/k8s/charts/keycloak/keycloak-auth-ingress.yaml
git rm infra/k8s/charts/keycloak/keycloak-ingress.yaml
git rm infra/k8s/charts/MiniO/minio-ingress.yaml
git commit -m "Remove nginx Ingress resources — replaced by Gateway API HTTPRoutes"
git push origin develop
```

Wait for ArgoCD to sync and prune the Ingress resources:

```bash
# Watch ArgoCD sync
kubectl get application mindstate-cluster -n argocd -o jsonpath='{.status.sync.status}'

# Confirm Ingress resources are gone from mindstate-ai
kubectl get ingress -n mindstate-ai
```

**Then delete the ArgoCD and OCR ingresses manually on the server:**

```bash
# ArgoCD ingress (manually applied, not managed by ArgoCD app)
kubectl delete ingress argocd-server-ingress -n argocd

# OCR ingress (managed by ocr-app helm release)
kubectl delete ingress ocr-app -n llm-models
```

**Verify all ingresses are gone:**

```bash
kubectl get ingress --all-namespaces
```

**Expected:** No Ingress resources anywhere (or only ones you intentionally kept).

### 4.3 Uninstall Nginx-Ingress Controller

```bash
# This frees 148.251.237.171 in MetalLB
helm uninstall ingress-nginx -n ingress-nginx

# Verify IP is released
kubectl get svc --all-namespaces | grep LoadBalancer
```

**Expected:** The nginx-ingress LoadBalancer Service is gone. The Envoy Gateway Service should now get the IP.

### 4.4 Verify Envoy Gateway Gets the IP

```bash
# Wait up to 60 seconds for MetalLB to assign the IP
kubectl get svc -n envoy-gateway-system -w
```

**Expected:** Envoy Gateway Service gets `EXTERNAL-IP: 148.251.237.171`.

If the IP doesn't appear after 60 seconds:

```bash
# Check MetalLB status
kubectl get ipaddresspool -n metallb-system -o yaml
kubectl logs -n metallb-system -l app.kubernetes.io/component=speaker --tail=20
```

### 4.5 Verify External Access

```bash
# From the server itself (should work since MetalLB L2 is local)
curl -sk https://ai.mindstate.tech/ | head -5
curl -sk https://ai.mindstate.tech/ai/api/health
curl -sk https://auth.mindstate.tech/realms/mindstate/.well-known/openid-configuration | head -3
curl -sk https://keycloak.mindstate.tech/ -w "\nHTTP: %{http_code}\n"
curl -sk https://s3.mindstate.tech/minio/health/live
curl -sk https://minio.mindstate.tech/ | head -5
curl -sk https://argocd.mindstate.tech/ -w "\nHTTP: %{http_code}\n"
curl -sk https://ocrayet2.preprodmindstate.cloud/ -w "\nHTTP: %{http_code}\n"
curl -sI http://ai.mindstate.tech/ | grep Location
```

**Checkpoint:** Send me the output of all the above. If anything fails, see the Emergency Rollback section below.

---

## Phase 5: Simplify UI Nginx ConfigMap

Now that the Gateway handles `/ai/` routing directly, remove the proxy_pass and all hacks from the UI nginx.

**Modify `infra/k8s/charts/ui/templates/configmap-nginx.yaml`:**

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

**What was removed:**
- Mixed-content JS injection (`sub_filter '</head>' '<script>...'`)
- `/ai/` proxy_pass block (with all the sub_filter MinIO rewrites)

**Push to develop:**

```bash
git checkout develop
git add infra/k8s/charts/ui/templates/configmap-nginx.yaml
git commit -m "Simplify UI nginx — remove /ai/ proxy and sub_filter hacks (Gateway handles routing)"
git push origin develop
```

After ArgoCD syncs, restart UI pods to pick up the new ConfigMap:

```bash
# ArgoCD may or may not restart pods on ConfigMap change — force it
kubectl rollout restart deployment ui -n mindstate-ai
kubectl rollout status deployment ui -n mindstate-ai

# Verify new config is loaded
kubectl exec -n mindstate-ai deploy/ui -- cat /etc/nginx/conf.d/default.conf | head -20
```

**Final verification:**

```bash
curl -sk https://ai.mindstate.tech/ | head -5
curl -sk https://ai.mindstate.tech/ai/api/health
```

---

## Phase 6: Cleanup

### Delete ingress-nginx Namespace

```bash
kubectl delete namespace ingress-nginx --ignore-not-found
```

### Verify Final State

```bash
# Gateway
kubectl get gateway mindstate-gateway -n mindstate-ai -o wide

# Routes (all namespaces)
kubectl get httproute -n mindstate-ai
kubectl get httproute -n argocd
kubectl get httproute -n llm-models

# Policies
kubectl get backendtrafficpolicy -n mindstate-ai
kubectl get backendtrafficpolicy -n llm-models
kubectl get clienttrafficpolicy -n mindstate-ai

# ReferenceGrants
kubectl get referencegrant -n argocd
kubectl get referencegrant -n llm-models

# No more Ingress anywhere
kubectl get ingress --all-namespaces

# Envoy proxy healthy
kubectl get pods -n envoy-gateway-system

# External IP
kubectl get svc -n envoy-gateway-system | grep LoadBalancer

# No more nginx-ingress
kubectl get namespace ingress-nginx 2>/dev/null
```

---

## Emergency Rollback

If things go wrong after the swap (Phase 4):

### Option A: Reinstall Nginx-Ingress (~2 minutes)

```bash
# Reinstall nginx-ingress (it will get the MetalLB IP back)
helm install ingress-nginx ingress-nginx/ingress-nginx \
  -n ingress-nginx --create-namespace

# Wait for it
kubectl wait --for=condition=Available deployment/ingress-nginx-controller \
  -n ingress-nginx --timeout=120s

# Verify IP
kubectl get svc -n ingress-nginx
```

Then revert the git changes:

```bash
# On your local machine
git checkout develop
git revert HEAD    # Reverts the ingress file deletion
git push origin develop
# ArgoCD will recreate the Ingress resources
```

### Option B: Delete Gateway to Free IP for Nginx (~1 minute)

```bash
# Delete the Gateway (Envoy proxy and its LB Service will be removed)
kubectl delete gateway mindstate-gateway -n mindstate-ai

# Reinstall nginx-ingress
helm install ingress-nginx ingress-nginx/ingress-nginx \
  -n ingress-nginx --create-namespace
```

### ArgoCD Pause (If Needed)

If ArgoCD is fighting your manual changes:

```bash
# Pause auto-sync
kubectl patch application mindstate-cluster -n argocd --type merge \
  -p '{"spec":{"syncPolicy":null}}'

# Do your fixes...

# Re-enable auto-sync when ready
kubectl patch application mindstate-cluster -n argocd --type merge \
  -p '{"spec":{"syncPolicy":{"automated":{"prune":true,"selfHeal":true},"syncOptions":["CreateNamespace=true","ApplyOutOfSyncOnly=true","RespectIgnoreDifferences=true","ServerSideApply=true","PruneLast=true","Replace=true"]}}}'
```

---

## Cross-Namespace Routing Summary

Both ArgoCD and OCR are in different namespaces from the Gateway. Here's how it works:

```
mindstate-ai namespace:
  ├── Gateway (mindstate-gateway)         ← all listeners defined here
  ├── HTTPRoutes (ui, keycloak, minio)    ← same-namespace backends
  ├── BackendTrafficPolicy (ai)
  └── ClientTrafficPolicy (global)

argocd namespace:
  ├── HTTPRoute (argocd-route)            ← references Gateway in mindstate-ai
  ├── ReferenceGrant (allow-gateway-tls)  ← allows Gateway to use argo-tls-secret
  └── Service (argocd-server:80)          ← backend

llm-models namespace:
  ├── HTTPRoute (ocr-route)               ← references Gateway in mindstate-ai
  ├── ReferenceGrant (allow-gateway-tls)  ← allows Gateway to use ocr-tls-secret
  ├── BackendTrafficPolicy (ocr)          ← 600s timeouts
  └── Service (ocr-app:80)               ← backend
```

The Gateway listeners for ArgoCD and OCR use `allowedRoutes.namespaces.from: Selector` with label `gateway-access=true` on the target namespaces. This is more secure than `from: All` — only explicitly labeled namespaces can attach routes.

---

## Quick Reference

```bash
# Gateway status
kubectl get gateway mindstate-gateway -n mindstate-ai -o wide

# All routes (all namespaces that have them)
kubectl get httproute -A

# All policies
kubectl get backendtrafficpolicy,clienttrafficpolicy -A

# ReferenceGrants
kubectl get referencegrant -A

# External IP
kubectl get svc -n envoy-gateway-system | grep LoadBalancer

# Envoy proxy logs
kubectl logs -n envoy-gateway-system \
  -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway --tail=100

# Envoy Gateway controller logs
kubectl logs deployment/envoy-gateway -n envoy-gateway-system --tail=100

# Debug routing
kubectl describe httproute ui-route -n mindstate-ai
kubectl describe httproute argocd-route -n argocd
kubectl describe httproute ocr-route -n llm-models

# Envoy config dump
kubectl port-forward -n envoy-gateway-system \
  deploy/envoy-mindstate-ai-mindstate-gateway 19000:19000
# Then: curl localhost:19000/config_dump | jq .
```
