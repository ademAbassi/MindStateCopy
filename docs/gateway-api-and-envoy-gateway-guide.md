# Kubernetes Gateway API & Envoy Gateway: Comprehensive Guide

**Date:** March 2026  
**Environment:** MindState AI Preprod  
**Purpose:** Deep-dive reference for understanding Gateway API, Envoy Gateway, and how they work in practice

---

## Table of Contents

1. [What is Gateway API?](#1-what-is-gateway-api)
2. [The Resource Model](#2-the-resource-model)
3. [Roles and Personas](#3-roles-and-personas)
4. [How Routing Works](#4-how-routing-works)
5. [When to Create Each Resource Type](#5-when-to-create-each-resource-type)
6. [What is Envoy Proxy?](#6-what-is-envoy-proxy)
7. [What is Envoy Gateway?](#7-what-is-envoy-gateway)
8. [Alternatives to Envoy Gateway](#8-alternatives-to-envoy-gateway)
9. [Comparison Table: Gateway API Implementations](#9-comparison-table-gateway-api-implementations)
10. [Policy Attachment Model](#10-policy-attachment-model)
11. [TLS and Certificate Management](#11-tls-and-certificate-management)
12. [Practical Examples from MindState](#12-practical-examples-from-mindstate)
13. [Common Patterns and Recipes](#13-common-patterns-and-recipes)
14. [Debugging and Troubleshooting](#14-debugging-and-troubleshooting)
15. [Gateway API vs. Ingress: Full Comparison](#15-gateway-api-vs-ingress-full-comparison)
16. [Gotchas and Lessons Learned](#16-gotchas-and-lessons-learned)
17. [Glossary](#17-glossary)

---

## 1. What is Gateway API?

Gateway API is an **official Kubernetes API** (part of the `gateway.networking.k8s.io` API group) for modeling service networking. It is the successor to the Ingress API and is developed by the [SIG-Network community](https://gateway-api.sigs.k8s.io/).

### Key Facts

- **GA since Kubernetes v1.26** (October 2023) for the core HTTPRoute resources
- **Not a controller** — it's a set of **CRD definitions** that controllers implement
- **Implementation-agnostic** — the same Gateway/HTTPRoute YAML works with Envoy, Istio, Traefik, NGINX, etc.
- **Expressive** — supports header-based routing, traffic splitting, request/response manipulation, and more
- **Role-oriented** — resources are designed around organizational roles (infra admin, cluster operator, app developer)

### What Problem Does It Solve?

The Ingress API has fundamental limitations:

| Problem | Ingress | Gateway API |
|---------|---------|-------------|
| Expressing complex routing | Impossible without annotations | Native (header matching, path rewriting, traffic weights) |
| Vendor-specific features | Scattered across 100+ annotations per controller | Typed CRDs with validation and schema |
| Role separation | One Ingress resource = one owner | Gateway (infra) vs. HTTPRoute (app team) |
| Protocol support | HTTP only | HTTP, HTTPS, gRPC, TCP, TLS, UDP |
| Portability | Annotations differ per controller | Core spec is portable across implementations |

### How Does It Relate to Ingress?

Gateway API **does not replace Ingress** — both can coexist. You can run nginx-ingress watching `Ingress` resources and Envoy Gateway watching `Gateway`/`HTTPRoute` resources side by side. They watch different CRDs and don't interfere. This is exactly how MindState's preprod migration works during the transition period.

Long-term, Ingress is frozen (no new features) while Gateway API is actively evolving.

---

## 2. The Resource Model

Gateway API uses a layered resource model. Think of it as building blocks that compose together:

```
                  ┌─────────────────────┐
                  │    GatewayClass      │  ← "Which controller?"
                  │   (cluster-scoped)   │     (like StorageClass for PVs)
                  └──────────┬──────────┘
                             │
                  ┌──────────▼──────────┐
                  │      Gateway         │  ← "What ports, protocols, TLS?"
                  │  (namespace-scoped)  │     (the load balancer / entry point)
                  └──────────┬──────────┘
                             │ parentRefs
            ┌────────────────┼────────────────┐
            ▼                ▼                ▼
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │  HTTPRoute   │ │  GRPCRoute   │ │  TLSRoute    │  ← "Where does traffic go?"
    │              │ │              │ │              │
    └──────────────┘ └──────────────┘ └──────────────┘
            │
            ▼
    ┌──────────────┐
    │  backendRefs │  ← Kubernetes Services (pods)
    └──────────────┘
```

### 2.1 GatewayClass

**What:** Defines which controller implements Gateway API. Analogous to `StorageClass` for PersistentVolumes.

**Scope:** Cluster-wide (not namespaced).

**Who creates it:** Infrastructure administrator (once per cluster, per controller).

**Example:**
```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: envoy
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
```

The `controllerName` is a domain-prefixed string that tells Kubernetes "the Envoy Gateway controller will handle any Gateway that references this class." Each implementation has its own controller name:

| Controller | controllerName |
|------------|---------------|
| Envoy Gateway | `gateway.envoyproxy.io/gatewayclass-controller` |
| Istio | `istio.io/gateway-controller` |
| NGINX Gateway Fabric | `gateway.nginx.org/nginx-gateway-controller` |
| Traefik | `traefik.io/gateway-controller` |
| Cilium | `io.cilium/gateway-controller` |

**You only change GatewayClass when switching implementations.** All your HTTPRoutes remain unchanged.

### 2.2 Gateway

**What:** The actual network entry point — a load balancer with listeners. One Gateway can have multiple listeners for different hostnames, ports, and protocols.

**Scope:** Namespaced.

**Who creates it:** Cluster operator / platform team.

**Key fields:**
- `gatewayClassName` — references a GatewayClass
- `listeners[]` — each listener defines a port, protocol, optional hostname, and TLS config
- `listeners[].allowedRoutes` — controls which namespaces can attach routes to this listener

**Example (MindState's gateway has 10 listeners — here's the pattern):**
```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: mindstate-gateway
  namespace: mindstate-preprod
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  gatewayClassName: envoy
  listeners:
    # HTTP catch-all for redirect
    - name: http-redirect
      port: 80
      protocol: HTTP
      allowedRoutes:
        namespaces:
          from: Same

    # HTTPS for main app
    - name: https-ai
      hostname: ai.preprodmindstate.cloud
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: ai-tls-secret
      allowedRoutes:
        namespaces:
          from: Same

    # HTTPS for another hostname
    - name: https-auth
      hostname: auth.preprodmindstate.cloud
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - name: keycloak-tls-secret
      allowedRoutes:
        namespaces:
          from: Same
```

**Each listener is independently addressable** — an HTTPRoute attaches to a specific listener via `parentRefs[].sectionName`.

**TLS modes:**
- `Terminate` — Gateway terminates TLS, forwards plain HTTP to backends (most common)
- `Passthrough` — Gateway passes encrypted traffic through to the backend (backend handles TLS)

### 2.3 HTTPRoute

**What:** Defines how HTTP requests are matched and where they are forwarded. This is the resource app teams interact with most.

**Scope:** Namespaced.

**Who creates it:** Application developer / team.

**Key fields:**
- `parentRefs[]` — which Gateway listener(s) this route attaches to
- `hostnames[]` — optional hostname filter (must be a subset of the listener's hostname)
- `rules[]` — ordered list of routing rules
- `rules[].matches[]` — conditions (path, headers, query params, method)
- `rules[].filters[]` — request/response transformations
- `rules[].backendRefs[]` — target Services

**Example:**
```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ui-route
  namespace: mindstate-preprod
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-ai           # Attaches to a specific listener
  hostnames:
    - ai.preprodmindstate.cloud
  rules:
    # Rule 1: /ai/* → FastAPI backend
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

    # Rule 2: /api/* → NestJS gateway
    - matches:
        - path:
            type: PathPrefix
            value: /api/
      backendRefs:
        - name: api
          port: 3000

    # Rule 3: /* → React SPA (catch-all)
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: ui-preprod
          port: 80
```

### 2.4 Other Route Types

| Route Type | Protocol | Status | Use Case |
|-----------|----------|--------|----------|
| **HTTPRoute** | HTTP/HTTPS | GA (v1) | Web apps, APIs, SPAs |
| **GRPCRoute** | gRPC | GA (v1) | gRPC microservices |
| **TLSRoute** | TLS | Experimental | TLS passthrough (SNI-based routing) |
| **TCPRoute** | TCP | Experimental | Databases, custom TCP protocols |
| **UDPRoute** | UDP | Experimental | DNS, game servers |

### 2.5 ReferenceGrant

**What:** Allows cross-namespace references. By default, an HTTPRoute in namespace A cannot reference a Service in namespace B. A `ReferenceGrant` in namespace B explicitly permits this.

**Example:** Allow routes in `mindstate-preprod` to reference services in `monitoring`:
```yaml
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata:
  name: allow-mindstate-routes
  namespace: monitoring
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      namespace: mindstate-preprod
  to:
    - group: ""
      kind: Service
```

---

## 3. Roles and Personas

Gateway API is explicitly designed around three organizational roles. This is a core architectural decision, not just a suggestion.

### 3.1 Infrastructure Provider

**Manages:** GatewayClass, EnvoyProxy (or equivalent controller config)

**Responsibilities:**
- Install and operate the Gateway API controller (e.g., Envoy Gateway Helm chart)
- Define GatewayClass resources
- Configure cloud-provider-specific settings (load balancer annotations, node placement)
- Upgrade the controller version

**In MindState terms:** The person who runs `helm install envoy-gateway` and manages the `EnvoyProxy` resource with Hetzner annotations.

### 3.2 Cluster Operator

**Manages:** Gateway, policies (SecurityPolicy, ClientTrafficPolicy)

**Responsibilities:**
- Create and configure Gateway resources (listeners, TLS, hostnames)
- Define cluster-wide policies (rate limits, timeouts, mTLS)
- Manage TLS certificates (via cert-manager integration)
- Control which namespaces can attach routes (`allowedRoutes`)

**In MindState terms:** The person who writes `gateway.yaml`, `traffic-policies.yaml`, and `security-policy.yaml`.

### 3.3 Application Developer

**Manages:** HTTPRoute, GRPCRoute, application-specific BackendTrafficPolicy

**Responsibilities:**
- Define routing rules for their application
- Set up path matching, header-based routing, traffic splitting
- Configure request/response filters (header modification, URL rewriting)
- Reference their application's Services as backends

**In MindState terms:** The team that writes `httproute-ui.yaml`, `httproute-keycloak.yaml`, etc.

### Why This Matters

In the Ingress world, a single Ingress resource controlled everything — TLS, routing, annotations for rate limiting, body size, timeouts. One team owned the resource but needed input from everyone.

With Gateway API:
- **Infra team** handles the load balancer config (GatewayClass + EnvoyProxy)
- **Platform team** handles TLS and policies (Gateway + policies)
- **App teams** handle their own routing (HTTPRoute)

Each team only needs permissions for their own resource types.

---

## 4. How Routing Works

### 4.1 Route Attachment

An HTTPRoute "attaches" to a Gateway listener via `parentRefs`:

```yaml
# HTTPRoute
spec:
  parentRefs:
    - name: mindstate-gateway      # Gateway name
      namespace: mindstate-preprod  # Gateway namespace (defaults to route's namespace)
      sectionName: https-ai        # Specific listener name (optional but recommended)
```

If `sectionName` is omitted, the route attaches to **all listeners** on the Gateway where the hostname matches. Specifying `sectionName` is a best practice because it's explicit.

### 4.2 Rule Matching (Priority Order)

When multiple rules or routes match, Gateway API uses **specificity-based priority**:

1. **Exact path** beats **PathPrefix** beats **RegularExpression**
2. **Longer path prefix** beats shorter (`/ai/conversations` beats `/ai/`)
3. **Header matches** add specificity
4. **Method matches** add specificity

Within the same HTTPRoute, rules are evaluated **top to bottom** — the first matching rule wins. Across different HTTPRoutes, the most specific match wins regardless of resource ordering.

**Example — these are in the correct priority order:**
```
/ai/conversations/export  →  Rule A (most specific — longest prefix)
/ai/conversations          →  Rule B
/ai/                       →  Rule C
/                          →  Rule D (least specific — catch-all)
```

### 4.3 Match Types

```yaml
rules:
  - matches:
      # Path matching
      - path:
          type: PathPrefix          # PathPrefix, Exact, or RegularExpression
          value: /ai/

      # Header matching (AND with path)
      - headers:
          - name: X-Api-Version
            value: "v2"
            type: Exact              # Exact or RegularExpression

      # Query parameter matching
      - queryParams:
          - name: debug
            value: "true"

      # HTTP method matching
      - method: POST
```

Multiple `matches` entries are **OR'd** — if any match, the rule fires.
Within a single match, conditions are **AND'd** — all must be true.

### 4.4 Filters

Filters transform requests/responses inline. Available filter types:

| Filter Type | What It Does | Direction |
|-------------|-------------|-----------|
| `RequestHeaderModifier` | Add/set/remove request headers | Request |
| `ResponseHeaderModifier` | Add/set/remove response headers | Response |
| `RequestRedirect` | Redirect the client (301/302/307/308) | Request |
| `URLRewrite` | Rewrite path or hostname before forwarding | Request |
| `RequestMirror` | Mirror traffic to another backend | Request |
| `ExtensionRef` | Implementation-specific filter | Varies |

**Example — set forwarded proto and add a custom header:**
```yaml
filters:
  - type: RequestHeaderModifier
    requestHeaderModifier:
      set:
        - name: X-Forwarded-Proto
          value: https
      add:
        - name: X-Request-Source
          value: gateway
      remove:
        - X-Legacy-Header
```

**Example — HTTP to HTTPS redirect:**
```yaml
filters:
  - type: RequestRedirect
    requestRedirect:
      scheme: https
      statusCode: 301
```

**Example — strip a path prefix:**
```yaml
filters:
  - type: URLRewrite
    urlRewrite:
      path:
        type: ReplacePrefixMatch
        replacePrefixMatch: /
```

### 4.5 Traffic Splitting (Canary/Blue-Green)

Gateway API natively supports weighted traffic splitting:

```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /api/
    backendRefs:
      - name: api-v1
        port: 3000
        weight: 90       # 90% of traffic
      - name: api-v2
        port: 3000
        weight: 10       # 10% of traffic (canary)
```

This is impossible with Ingress without controller-specific annotations.

---

## 5. When to Create Each Resource Type

### Decision Flowchart

```
Need to expose a service to the internet?
│
├── New hostname (e.g., newservice.example.com)?
│   ├── YES → Add a new listener to the Gateway
│   │         Then create a new HTTPRoute with parentRef to that listener
│   └── NO (existing hostname)
│       └── Create a new HTTPRoute rule (or new HTTPRoute resource)
│           with parentRef to the existing listener
│
├── Need rate limiting, timeouts, or retries?
│   └── Create a BackendTrafficPolicy targeting the HTTPRoute
│
├── Need client-side settings (request body size, idle timeout)?
│   └── Create a ClientTrafficPolicy targeting the Gateway
│
├── Need mTLS or auth?
│   └── Create a SecurityPolicy targeting the Gateway or HTTPRoute
│
├── Need cross-namespace service reference?
│   └── Create a ReferenceGrant in the target namespace
│
└── Need to customize the load balancer (cloud annotations)?
    └── Create an EnvoyProxy and reference it from GatewayClass
```

### Practical Decision Matrix

| Scenario | What to Create | Example from MindState |
|----------|---------------|----------------------|
| New microservice on existing hostname | HTTPRoute rule in existing HTTPRoute file | Adding `/api/` rule to `httproute-ui.yaml` |
| New microservice on new hostname | Gateway listener + new HTTPRoute file | Adding `nexus.preprodmindstate.cloud` |
| Rate limit a specific route | BackendTrafficPolicy targeting the HTTPRoute | `trial-rate-limit` for trial hostname |
| Set timeouts for a backend | BackendTrafficPolicy targeting the HTTPRoute | `ai-backend-policy` for AI streaming |
| Global timeout for all routes | ClientTrafficPolicy targeting the Gateway | `global-client-policy` |
| HTTP-to-HTTPS redirect | HTTPRoute with RequestRedirect filter on port 80 listener | `http-to-https-redirect` |
| Add headers before forwarding | RequestHeaderModifier filter on the rule | `X-Forwarded-Proto: https` on AI rule |
| mTLS for admin routes | SecurityPolicy targeting the HTTPRoute | Planned for Envoy Gateway v1.3+ |
| Custom LB annotations | EnvoyProxy referenced by GatewayClass | `hetzner-proxy-config` |

### One HTTPRoute vs. Multiple HTTPRoutes?

**Same HTTPRoute** when:
- Routes share the same hostname and listener
- Routes are managed by the same team
- You want ordering to be explicit (top-to-bottom in `rules[]`)

**Separate HTTPRoutes** when:
- Different hostnames (recommended: one HTTPRoute per hostname)
- Different teams own different routes
- Different policies need to target them (BackendTrafficPolicy targets a whole HTTPRoute, not individual rules)

**MindState uses separate HTTPRoutes per hostname group:**
- `httproute-ui.yaml` — main app (`ai.preprodmindstate.cloud`)
- `httproute-keycloak.yaml` — auth + legacy keycloak
- `httproute-minio.yaml` — S3 API + console
- `httproute-trial.yaml` — trial hostname
- `httproute-redirect.yaml` — HTTP→HTTPS

---

## 6. What is Envoy Proxy?

### The Core: Envoy Proxy

**Envoy** is an open-source, high-performance **L4/L7 proxy** written in C++. Originally built at Lyft in 2015, it's now a **CNCF graduated project** (same tier as Kubernetes itself).

Envoy is **not a Kubernetes-specific tool**. It's a standalone network proxy that can run anywhere — bare metal, VMs, containers, sidecars. It handles:

- **L7 HTTP/2 and gRPC** routing, load balancing, retries, timeouts
- **L4 TCP/UDP** proxying
- **TLS termination and origination**
- **Observability** — rich metrics (via Prometheus), distributed tracing (Jaeger, Zipkin, OpenTelemetry), structured access logs
- **Hot restart** — configuration updates without dropping connections
- **xDS API** — dynamic configuration via gRPC (no config file reloads needed)

### How Envoy Differs from Nginx

| Feature | Envoy | Nginx |
|---------|-------|-------|
| **Configuration** | Dynamic via xDS API (gRPC) | Static files + reload signal |
| **Protocol support** | HTTP/1.1, HTTP/2, HTTP/3, gRPC, TCP, UDP | HTTP/1.1, HTTP/2, TCP, UDP |
| **Observability** | Built-in metrics, tracing, access logs | Basic access logs, stub_status |
| **Hot reload** | Zero-downtime via xDS or hot restart | Graceful reload (brief interruption possible) |
| **Service mesh** | Native sidecar support (Istio, etc.) | Not designed for sidecar use |
| **Extension model** | Wasm filters, Lua, C++ | Lua, C modules, njs |
| **Configuration language** | YAML/JSON (via xDS proto) | Custom nginx.conf syntax |
| **Memory model** | Per-worker thread, no shared state | Multi-process, shared memory |

### Key Concept: xDS

The **xDS protocol** is Envoy's dynamic configuration API. Instead of reading config files, Envoy receives configuration updates over gRPC from a **control plane**. The "x" stands for various discovery services:

- **LDS** (Listener Discovery Service) — listeners/ports
- **RDS** (Route Discovery Service) — routing rules
- **CDS** (Cluster Discovery Service) — upstream clusters (backends)
- **EDS** (Endpoint Discovery Service) — individual endpoints (pod IPs)
- **SDS** (Secret Discovery Service) — TLS certificates

This is how Envoy Gateway works: it translates your Gateway/HTTPRoute YAML into xDS configuration and streams it to the Envoy proxy instances.

---

## 7. What is Envoy Gateway?

**Envoy Gateway** is a **Kubernetes Gateway API controller** that uses Envoy Proxy as its data plane. It's the official Envoy project for Kubernetes ingress.

### Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   Kubernetes Cluster                     │
│                                                          │
│  ┌──────────────────────────────────────┐                │
│  │       envoy-gateway-system           │                │
│  │                                       │                │
│  │  ┌─────────────────────┐              │                │
│  │  │   Envoy Gateway     │◄─── Watches ──── Gateway     │
│  │  │   (Control Plane)   │              │    HTTPRoute   │
│  │  │                     │              │    Policies    │
│  │  │   - Reads K8s CRDs  │              │                │
│  │  │   - Translates to   │              │                │
│  │  │     xDS config      │              │                │
│  │  │   - Streams to      │              │                │
│  │  │     Envoy proxies   │              │                │
│  │  └─────────┬───────────┘              │                │
│  │            │ xDS (gRPC)               │                │
│  │            ▼                           │                │
│  │  ┌─────────────────────┐              │                │
│  │  │   Envoy Proxy       │◄─── LoadBalancer Service      │
│  │  │   (Data Plane)      │              │                │
│  │  │                     │──── Traffic ──── Backend Pods  │
│  │  │   - Terminates TLS  │              │                │
│  │  │   - Routes traffic  │              │                │
│  │  │   - Enforces policy │              │                │
│  │  └─────────────────────┘              │                │
│  └──────────────────────────────────────┘                │
└─────────────────────────────────────────────────────────┘
```

### How It Works Step-by-Step

1. **You apply a Gateway resource** → Envoy Gateway creates an Envoy Proxy Deployment + LoadBalancer Service in `envoy-gateway-system`
2. **You apply an HTTPRoute** → Envoy Gateway translates it to xDS route config and streams it to the Envoy proxy
3. **Traffic arrives** at the LoadBalancer → hits the Envoy proxy → gets routed based on xDS config → forwarded to backend pods
4. **You update an HTTPRoute** → Envoy Gateway detects the change, generates new xDS, and hot-updates Envoy (zero downtime)

### Envoy Gateway-Specific CRDs

Beyond the standard Gateway API resources, Envoy Gateway adds its own policy CRDs:

| CRD | Purpose |
|-----|---------|
| `EnvoyProxy` | Customize the Envoy data-plane deployment (annotations, resources, replicas) |
| `BackendTrafficPolicy` | Timeouts, retries, rate limiting, circuit breaking |
| `ClientTrafficPolicy` | Client-facing settings (request timeouts, HTTP version) |
| `SecurityPolicy` | mTLS, JWT auth, CORS, OIDC, basic auth |
| `EnvoyExtensionPolicy` | Wasm filters, external processing |
| `BackendTLSPolicy` | TLS settings for connecting to backends |

These CRDs use the **Policy Attachment model** (see section 10).

### Installation

```bash
# Install Envoy Gateway (includes Gateway API CRDs)
helm install envoy-gateway oci://docker.io/envoyproxy/gateway-helm \
  --version v1.2.0 \
  -n envoy-gateway-system \
  --create-namespace

# Verify
kubectl get pods -n envoy-gateway-system
kubectl get gatewayclass
```

**Critical:** Do NOT install Gateway API CRDs separately via `kubectl apply`. Let the Helm chart manage them to avoid CRD ownership conflicts.

---

## 8. Alternatives to Envoy Gateway

There are multiple Gateway API implementations. The choice depends on your existing stack, feature requirements, and operational preferences.

### 8.1 NGINX Gateway Fabric

- **By:** F5/NGINX
- **Data Plane:** NGINX (open-source)
- **Status:** GA (v1.5+)
- **controllerName:** `gateway.nginx.org/nginx-gateway-controller`

**Strengths:**
- Familiar if your team knows NGINX
- Lightweight, low resource usage
- Simple to operate

**Weaknesses:**
- Fewer policy CRDs than Envoy Gateway (no native rate limiting or auth policies via CRDs)
- Static config reload model (not as dynamic as xDS)
- No built-in distributed tracing
- Policy features lag behind Envoy Gateway

**Best for:** Teams already running NGINX who want a simple Gateway API migration.

### 8.2 Istio

- **By:** Google, IBM, solo.io
- **Data Plane:** Envoy (same proxy as Envoy Gateway)
- **Status:** GA
- **controllerName:** `istio.io/gateway-controller`

**Strengths:**
- Full service mesh capabilities (mTLS everywhere, traffic management, observability)
- Gateway API is Istio's recommended ingress method since v1.18
- Ambient mesh mode (no sidecars) available since v1.22
- Most mature Envoy-based solution

**Weaknesses:**
- Heavy — installs `istiod` control plane, optional sidecars, Prometheus, Grafana, Kiali
- Steep learning curve
- Overkill if you only need ingress (not service mesh)
- More moving parts = more operational complexity

**Best for:** Teams that need a full service mesh AND Gateway API ingress in one solution.

### 8.3 Traefik

- **By:** Traefik Labs
- **Data Plane:** Traefik (Go-based proxy)
- **Status:** GA
- **controllerName:** `traefik.io/gateway-controller`

**Strengths:**
- Excellent dashboard for route visualization
- Automatic Let's Encrypt certificate management (built-in, no cert-manager needed)
- Middleware system (like filters but more flexible)
- Docker and Kubernetes native

**Weaknesses:**
- Some advanced Gateway API features supported via Traefik-specific CRDs, not standard policies
- Commercial features (rate limiting, WAF) require Traefik Enterprise
- Single-binary architecture means less flexibility for large-scale deployments

**Best for:** Small-to-medium deployments wanting a batteries-included solution with a nice UI.

### 8.4 Cilium Gateway API

- **By:** Isovalent (now Cisco)
- **Data Plane:** eBPF (kernel-level packet processing)
- **Status:** GA
- **controllerName:** `io.cilium/gateway-controller`

**Strengths:**
- eBPF-based — bypasses kube-proxy, extremely fast
- No sidecar needed (networking is in the kernel)
- Combined CNI + ingress + service mesh in one tool
- Hubble for observability

**Weaknesses:**
- Requires Cilium as CNI (can't use with Calico, Flannel, etc.)
- Cluster-wide change — you can't "just try" Cilium Gateway without replacing your CNI
- Fewer HTTP-level policy features compared to Envoy Gateway

**Best for:** Teams already using Cilium as their CNI who want gateway functionality without adding another component.

### 8.5 Kong Gateway

- **By:** Kong Inc.
- **Data Plane:** Kong (built on OpenResty/NGINX)
- **Status:** GA
- **controllerName:** `konghq.com/kic-gateway-controller`

**Strengths:**
- Massive plugin ecosystem (100+ plugins for auth, rate limiting, transformations)
- Kong Manager UI
- Strong API management features (developer portal, analytics)

**Weaknesses:**
- Most useful features are in Kong Enterprise (paid)
- Heavier than alternatives
- Plugin system is powerful but adds complexity

**Best for:** API-centric platforms that need API management features beyond basic routing.

### 8.6 HAProxy Kubernetes Ingress

- **By:** HAProxy Technologies
- **Data Plane:** HAProxy
- **Status:** Beta/experimental Gateway API support
- **controllerName:** `haproxy.org/gateway-controller`

**Strengths:**
- HAProxy is battle-tested for raw TCP/HTTP performance
- Low latency, high throughput

**Weaknesses:**
- Gateway API support is less mature
- Smaller community around Gateway API features

**Best for:** Performance-critical TCP/HTTP workloads where HAProxy is already in use.

---

## 9. Comparison Table: Gateway API Implementations

| Feature | Envoy Gateway | NGINX GW Fabric | Istio | Traefik | Cilium | Kong |
|---------|:---:|:---:|:---:|:---:|:---:|:---:|
| **HTTPRoute** | GA | GA | GA | GA | GA | GA |
| **GRPCRoute** | GA | GA | GA | GA | GA | Beta |
| **TLSRoute** | GA | - | GA | Beta | GA | - |
| **TCPRoute** | GA | - | GA | Beta | GA | - |
| **UDPRoute** | - | - | - | Beta | GA | - |
| **Rate Limiting** | CRD | - | CRD | Enterprise | CRD | Plugin |
| **mTLS (client)** | v1.3+ | - | GA | CRD | - | Plugin |
| **JWT Auth** | CRD | - | CRD | Enterprise | - | Plugin |
| **OIDC Auth** | CRD | - | CRD | Enterprise | - | Plugin |
| **Timeouts/Retries** | CRD | - | CRD | Annotation | CRD | Plugin |
| **Traffic Splitting** | GA | GA | GA | GA | GA | GA |
| **URL Rewrite** | GA | GA | GA | GA | GA | GA |
| **Header Modification** | GA | GA | GA | GA | GA | GA |
| **Observability** | Envoy metrics | NGINX metrics | Full (Prometheus, Jaeger, Kiali) | Dashboard + Metrics | Hubble | Analytics |
| **Service Mesh** | No | No | Yes | Yes | Yes | No |
| **CNCF Status** | Sandbox | - | Graduated | Incubating | Graduated | - |
| **Ease of Operation** | Medium | Easy | Hard | Easy | Medium | Medium |
| **Resource Footprint** | Low-Medium | Low | High | Low | Requires CNI | Medium |

**Why MindState chose Envoy Gateway:**
1. CNCF reference implementation — likely to have the best long-term Gateway API compliance
2. Native policy CRDs (rate limiting, timeouts, auth) without requiring a service mesh
3. Good middle ground between simplicity (NGINX) and full mesh (Istio)
4. Rich Envoy observability (metrics, tracing, access logs)
5. Doesn't require replacing the CNI (unlike Cilium)

---

## 10. Policy Attachment Model

Gateway API introduces a standardized way to attach policies to resources. This is how rate limiting, timeouts, auth, and other operational concerns are expressed without polluting route definitions.

### How It Works

A policy resource uses `targetRef` to point at the resource it applies to:

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: ai-backend-policy
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: HTTPRoute              # Target type
    name: ui-route               # Target name
  timeout:
    tcp:
      connectTimeout: 15s
    http:
      connectionIdleTimeout: 3600s
      maxConnectionDuration: 3600s
```

### Target Hierarchy

Policies can target different levels, with more specific targets overriding broader ones:

```
GatewayClass  (broadest — applies to all Gateways of this class)
    └── Gateway  (applies to all routes on this Gateway)
        └── HTTPRoute  (applies to all rules in this route)
            └── HTTPRoute rule  (most specific — future, not yet supported)
```

**Example from MindState:**
- `global-client-policy` → targets **Gateway** → applies to everything
- `ai-backend-policy` → targets **HTTPRoute** `ui-route` → applies only to AI/API/UI routes
- `trial-rate-limit` → targets **HTTPRoute** `trial-route` → applies only to trial

### Override vs. Default

Policies can specify whether they are **defaults** (can be overridden by more specific policies) or **overrides** (cannot be overridden). This allows platform teams to set guardrails:

```yaml
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: mindstate-gateway
  override:          # App teams CANNOT override this
    rateLimit: ...
  default:           # App teams CAN override this with more specific policies
    timeout: ...
```

---

## 11. TLS and Certificate Management

### TLS Termination at the Gateway

The Gateway terminates TLS. This means:
1. Client connects to the Gateway over HTTPS
2. Gateway decrypts TLS using the referenced certificate
3. Gateway forwards **plain HTTP** to the backend pod
4. Backend sees `http://` as the scheme

This is why `X-Forwarded-Proto` is essential — the backend needs to know the original client used HTTPS.

### Certificate References

Certificates are stored as Kubernetes Secrets and referenced from Gateway listeners:

```yaml
# Gateway listener
listeners:
  - name: https-ai
    port: 443
    protocol: HTTPS
    tls:
      mode: Terminate
      certificateRefs:
        - name: ai-tls-secret    # Must be a kubernetes.io/tls Secret
```

### cert-manager Integration

cert-manager has native Gateway API support. Add the annotation to the Gateway:

```yaml
metadata:
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
```

cert-manager will:
1. Detect Gateway listeners with `certificateRefs`
2. Automatically create Certificate resources
3. Issue and renew certificates via Let's Encrypt (or whatever issuer)
4. Store them in the referenced Secrets

### The X-Forwarded-Proto Gotcha

**This is the #1 pitfall when migrating from Ingress to Gateway API.**

Nginx-ingress sets `X-Forwarded-Proto: https` automatically. **Envoy Gateway does NOT.** You must add it explicitly as a filter:

```yaml
filters:
  - type: RequestHeaderModifier
    requestHeaderModifier:
      set:
        - name: X-Forwarded-Proto
          value: https
```

Without this, any backend that generates redirects (like FastAPI's trailing-slash redirect) will use `http://` in the `Location` header, causing mixed content errors. See the MindState migration doc Error #10 for the full story.

Additionally, the backend must be configured to **trust** this header. For example, uvicorn requires `FORWARDED_ALLOW_IPS=*` to trust proxy headers from non-localhost IPs.

---

## 12. Practical Examples from MindState

These are real, production-tested configurations from the MindState preprod environment.

### 12.1 Multi-Service Routing on One Hostname

**File:** `httproute-ui.yaml`

Routes three different backends on `ai.preprodmindstate.cloud`:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ui-route
  namespace: mindstate-preprod
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-ai
  hostnames:
    - ai.preprodmindstate.cloud
  rules:
    # Most specific first: /ai/* → FastAPI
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

    # Next: /api/* → NestJS
    - matches:
        - path:
            type: PathPrefix
            value: /api/
      backendRefs:
        - name: api
          port: 3000

    # Catch-all: /* → React SPA
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: ui-preprod
          port: 80
```

**Key points:**
- Rules are ordered most-specific to least-specific
- The catch-all `/` MUST be last (otherwise it matches everything)
- `X-Forwarded-Proto` filter only on the AI rule (the one that generates redirects)

### 12.2 HTTP-to-HTTPS Redirect

**File:** `httproute-redirect.yaml`

All HTTP traffic on port 80 gets a 301 redirect to HTTPS:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: http-to-https-redirect
  namespace: mindstate-preprod
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: http-redirect       # Attaches to the port-80 listener
  rules:
    - filters:
        - type: RequestRedirect
          requestRedirect:
            scheme: https
            statusCode: 301
```

This replaces `nginx.ingress.kubernetes.io/ssl-redirect: "true"`.

### 12.3 Rate Limiting per Source IP

**File:** `traffic-policies.yaml`

1 request per second per IP for the trial hostname:

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: trial-rate-limit
  namespace: mindstate-preprod
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: trial-route
  rateLimit:
    type: Local
    local:
      rules:
        - limit:
            requests: 1
            unit: Second
          clientSelectors:
            - sourceCIDR:
                value: "0.0.0.0/0"
                type: Distinct        # Each IP gets its own bucket
```

**Gotcha:** `sourceCIDR.value` is required even with `type: Distinct`. Use `0.0.0.0/0` to match all IPs.

### 12.4 Long Timeouts for Streaming/LLM

**File:** `backend-policy-ai.yaml`

AI endpoints need long timeouts for LLM streaming and file processing:

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: ai-backend-policy
  namespace: mindstate-preprod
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

**Critical:** Do NOT use inline `timeouts` in HTTPRoute rules — they cause silent routing failures in Envoy Gateway v1.2.0 (see migration doc Error #7). Always use BackendTrafficPolicy.

### 12.5 Custom Load Balancer Annotations

**File:** `envoy-proxy.yaml`

Hetzner (and other cloud providers) need annotations on the LoadBalancer Service. Since Envoy Gateway auto-creates this Service, you customize it via `EnvoyProxy`:

```yaml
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
        type: LoadBalancer
        annotations:
          load-balancer.hetzner.cloud/location: "nbg1"
          load-balancer.hetzner.cloud/name: "mindstate-preprod-gateway"
          load-balancer.hetzner.cloud/use-private-ip: "true"
```

Then reference it from GatewayClass:

```yaml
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

This pattern applies to any cloud provider (AWS ALB annotations, GCP NEG annotations, etc.).

### 12.6 Same Service, Multiple Hostnames

**File:** `httproute-keycloak.yaml`

Keycloak is exposed on two hostnames, each with its own TLS certificate but routing to the same backend:

```yaml
# auth.preprodmindstate.cloud
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: keycloak-auth-route
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-auth
  hostnames:
    - auth.preprodmindstate.cloud
  rules:
    - backendRefs:
        - name: keycloak
          port: 8080
---
# keycloak.preprodmindstate.cloud
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: keycloak-legacy-route
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-keycloak
  hostnames:
    - keycloak.preprodmindstate.cloud
  rules:
    - backendRefs:
        - name: keycloak
          port: 8080
```

### 12.7 Same Service, Multiple Ports

**File:** `httproute-minio.yaml`

MinIO exposes two ports — S3 API (9000) and Web Console (9001) — on different hostnames:

```yaml
# S3 API
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: minio-s3-route
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-s3
  hostnames:
    - s3.preprodmindstate.cloud
  rules:
    - backendRefs:
        - name: minio
          port: 9000
---
# Web Console
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: minio-console-route
spec:
  parentRefs:
    - name: mindstate-gateway
      sectionName: https-minio
  hostnames:
    - minio.preprodmindstate.cloud
  rules:
    - backendRefs:
        - name: minio
          port: 9001
```

---

## 13. Common Patterns and Recipes

### 13.1 Canary Deployment

Route 5% of traffic to a new version:

```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /api/
    backendRefs:
      - name: api-stable
        port: 3000
        weight: 95
      - name: api-canary
        port: 3000
        weight: 5
```

### 13.2 A/B Testing via Header

Route requests with a specific header to a different backend:

```yaml
rules:
  # Header match (more specific) — checked first
  - matches:
      - path:
          type: PathPrefix
          value: /api/
        headers:
          - name: X-Feature-Flag
            value: new-ui
    backendRefs:
      - name: api-beta
        port: 3000

  # Default (less specific)
  - matches:
      - path:
          type: PathPrefix
          value: /api/
    backendRefs:
      - name: api-stable
        port: 3000
```

### 13.3 Path Prefix Stripping

Backend expects `/` but Gateway receives `/app/`:

```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /app/
    filters:
      - type: URLRewrite
        urlRewrite:
          path:
            type: ReplacePrefixMatch
            replacePrefixMatch: /
    backendRefs:
      - name: my-app
        port: 8080
```

`/app/foo/bar` becomes `/foo/bar`.

### 13.4 Redirect One Path to Another

```yaml
rules:
  - matches:
      - path:
          type: Exact
          value: /old-page
    filters:
      - type: RequestRedirect
        requestRedirect:
          path:
            type: ReplaceFullPath
            replaceFullPath: /new-page
          statusCode: 301
```

### 13.5 CORS via Response Headers

```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /api/
    filters:
      - type: ResponseHeaderModifier
        responseHeaderModifier:
          set:
            - name: Access-Control-Allow-Origin
              value: "https://example.com"
            - name: Access-Control-Allow-Methods
              value: "GET, POST, PUT, DELETE, OPTIONS"
            - name: Access-Control-Allow-Headers
              value: "Content-Type, Authorization"
```

Note: For complex CORS (preflight handling), use Envoy Gateway's SecurityPolicy CORS support instead.

### 13.6 Mirror Traffic for Testing

Send a copy of production traffic to a test backend without affecting the response:

```yaml
rules:
  - matches:
      - path:
          type: PathPrefix
          value: /api/
    filters:
      - type: RequestMirror
        requestMirror:
          backendRef:
            name: api-shadow
            port: 3000
    backendRefs:
      - name: api-production
        port: 3000
```

---

## 14. Debugging and Troubleshooting

### 14.1 Check Gateway Status

```bash
# Is the Gateway programmed?
kubectl get gateway -n mindstate-preprod
# Look for PROGRAMMED=True and an ADDRESS

# Detailed status
kubectl describe gateway mindstate-gateway -n mindstate-preprod
# Look at Status.Listeners — each should show AttachedRoutes > 0
```

### 14.2 Check HTTPRoute Status

```bash
# Are routes accepted?
kubectl get httproute -n mindstate-preprod
# Each route should show ACCEPTED=True

# Detailed status
kubectl describe httproute ui-route -n mindstate-preprod
# Look at Status.Parents — should show Accepted: True
# If not, check Status.Parents[].Conditions for the reason
```

Common rejection reasons:
- **UnsupportedValue** — you used a field the controller doesn't support
- **RefNotPermitted** — cross-namespace reference without ReferenceGrant
- **BackendNotFound** — the target Service doesn't exist
- **NoMatchingParent** — parentRef doesn't match any listener

### 14.3 Check Envoy Proxy Logs

```bash
# Find the Envoy proxy pod
kubectl get pods -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway

# Stream logs
kubectl logs -n envoy-gateway-system \
  -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway \
  --tail=100 -f
```

### 14.4 Dump Envoy Configuration

```bash
# Port-forward to the Envoy admin interface
kubectl port-forward -n envoy-gateway-system \
  deploy/envoy-mindstate-preprod-mindstate-gateway 19000:19000

# In another terminal:
# Full config dump
curl localhost:19000/config_dump | jq .

# Just routes
curl localhost:19000/config_dump?resource=dynamic_route_configs | jq .

# Just clusters (backends)
curl localhost:19000/config_dump?resource=dynamic_active_clusters | jq .

# Just listeners
curl localhost:19000/config_dump?resource=dynamic_listeners | jq .
```

### 14.5 Test Routing Without DNS

```bash
# Bypass DNS and hit the Gateway directly
curl -v --resolve ai.preprodmindstate.cloud:443:46.225.42.139 \
  https://ai.preprodmindstate.cloud/ai/api/health
```

### 14.6 Check Events

```bash
# Gateway-related events
kubectl get events -n mindstate-preprod --field-selector reason=ReconcileError

# All recent events
kubectl get events -n mindstate-preprod --sort-by='.lastTimestamp' | tail -20

# Envoy Gateway controller events
kubectl get events -n envoy-gateway-system --sort-by='.lastTimestamp' | tail -20
```

### 14.7 Common Problems

| Problem | Check | Likely Cause |
|---------|-------|-------------|
| Gateway IP is `<pending>` | `kubectl get svc -n envoy-gateway-system` | Missing cloud LB annotations (EnvoyProxy) |
| Route shows not accepted | `kubectl describe httproute <name>` | Unsupported field, missing backend, wrong parentRef |
| 404 on requests | Check route specificity | More specific route is matching first |
| 405 on requests | Check if the right backend receives traffic | Rule silently skipped (e.g., inline timeouts bug) |
| Mixed content | Check `X-Forwarded-Proto` filter + backend trust | Missing header modifier or backend ignoring proxy headers |
| Timeouts on streaming | Check BackendTrafficPolicy | Using inline HTTPRoute timeouts (broken in v1.2.0) |
| CORS errors | Check SecurityPolicy or response headers | Missing CORS configuration |

---

## 15. Gateway API vs. Ingress: Full Comparison

| Aspect | Ingress | Gateway API |
|--------|---------|-------------|
| **API Group** | `networking.k8s.io` | `gateway.networking.k8s.io` |
| **API Status** | Frozen (v1, no new features) | Actively evolving (new features every release) |
| **Resources** | 1 (Ingress) | 6+ (GatewayClass, Gateway, HTTPRoute, GRPCRoute, ReferenceGrant, ...) |
| **Protocol** | HTTP/HTTPS only | HTTP, gRPC, TCP, TLS, UDP |
| **Role Model** | Single resource, single owner | Layered (infra → cluster op → app dev) |
| **Routing** | Path + host only | Path, host, headers, query params, method, weights |
| **Traffic Splitting** | Not supported (vendor annotations) | Native `weight` on `backendRefs` |
| **Header Modification** | Vendor annotations | Native `RequestHeaderModifier`/`ResponseHeaderModifier` filters |
| **URL Rewriting** | Vendor annotations | Native `URLRewrite` filter |
| **Redirects** | Vendor annotations | Native `RequestRedirect` filter |
| **Rate Limiting** | Vendor annotations | Policy CRDs (implementation-specific but typed) |
| **Timeouts** | Vendor annotations | Policy CRDs + HTTPRoute `timeouts` field |
| **mTLS** | Vendor annotations | SecurityPolicy CRD |
| **Multi-namespace** | Not supported | ReferenceGrant enables cross-namespace references |
| **Portability** | Annotations differ per controller | Core resources are portable |
| **Validation** | Minimal (most logic is in annotations) | Rich schema validation + admission webhooks |
| **Status Reporting** | Limited (`status.loadBalancer`) | Detailed per-listener and per-route status |

### Migration Complexity

Migrating from Ingress to Gateway API is conceptually straightforward:

```
Ingress resource   →   HTTPRoute resource
Ingress annotations →  Policy CRDs (BackendTrafficPolicy, ClientTrafficPolicy, SecurityPolicy)
IngressClass       →   GatewayClass + Gateway
TLS in Ingress     →   TLS in Gateway listener
```

The main complexity is that vendor-specific annotations (which differ between nginx-ingress, Traefik, etc.) must be replaced with typed policy resources. This is more verbose but also more explicit and validatable.

---

## 16. Gotchas and Lessons Learned

These are hard-won lessons from the MindState migration.

### 16.1 Envoy Does NOT Set X-Forwarded-Proto Automatically

Unlike nginx-ingress, Envoy Gateway does not automatically add `X-Forwarded-Proto: https` to proxied requests. You must add a `RequestHeaderModifier` filter on every HTTPRoute rule where the backend needs to know the original protocol.

**When is this necessary?** When the backend generates redirects (e.g., FastAPI trailing-slash redirects, OAuth redirects, any `Location` header).

### 16.2 Backend Must Trust the Forwarded Header

Even with `X-Forwarded-Proto` set by Envoy, the backend must be configured to trust it. Common settings:

| Backend | Setting |
|---------|---------|
| **uvicorn** | `FORWARDED_ALLOW_IPS=*` env var or `--forwarded-allow-ips='*'` flag |
| **Django** | `SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")` |
| **Express.js** | `app.set('trust proxy', true)` |
| **Spring Boot** | `server.forward-headers-strategy=native` |
| **Rails** | Automatic with `config.force_ssl = true` |

### 16.3 Inline HTTPRoute Timeouts Are Buggy

In Envoy Gateway v1.2.0, adding `timeouts:` directly to HTTPRoute rules causes the rule to be **silently skipped**. Traffic falls through to the next matching rule. Always use `BackendTrafficPolicy` for timeouts.

### 16.4 BackendTrafficPolicy Targets Entire HTTPRoutes

You cannot target a single rule within an HTTPRoute. If you need different timeout policies for `/ai/` vs `/api/` on the same hostname, put them in separate HTTPRoute resources.

### 16.5 CRD Ownership Matters

Never install Gateway API CRDs with `kubectl apply` if you're also using the Envoy Gateway Helm chart. The two field managers will conflict. Let Helm manage the CRDs.

### 16.6 Hetzner Hairpin NAT

If you're on Hetzner Cloud, you cannot curl the LoadBalancer IP from within the cluster. Hetzner LBs don't support hairpin NAT. Always test from an external machine or use internal Service DNS names.

### 16.7 Helm Three-Way Merge Gotcha

If a ConfigMap (or any resource) was previously applied with `kubectl apply`, Helm may not update it because the three-way merge detects no change from its perspective. Solution: delete the resource and let Helm recreate it, or use `helm template | kubectl apply -f -`.

### 16.8 Rule Ordering in HTTPRoutes

Rules within an HTTPRoute are evaluated top-to-bottom. Always put more specific paths before less specific ones. A catch-all `/` must be the last rule.

Across HTTPRoutes (when multiple routes attach to the same listener), the Gateway API spec says the most specific match wins regardless of resource ordering. However, it's still good practice to keep related routes in one HTTPRoute for clarity.

### 16.9 sectionName Is Your Friend

Always specify `sectionName` in `parentRefs` to attach to a specific listener. Without it, the route attaches to all matching listeners, which can cause unexpected behavior if you add new listeners later.

### 16.10 EnvoyProxy Must Be in envoy-gateway-system

The `EnvoyProxy` resource must be in the `envoy-gateway-system` namespace (where the Envoy Gateway controller runs), not in your application namespace. The GatewayClass references it by name + namespace.

---

## 17. Glossary

| Term | Definition |
|------|-----------|
| **Gateway API** | A set of Kubernetes CRDs for service networking (successor to Ingress) |
| **GatewayClass** | Cluster-scoped resource defining which controller implements the API |
| **Gateway** | The network entry point (load balancer, listeners, TLS termination) |
| **HTTPRoute** | Defines HTTP routing rules (path matching, header matching, backends) |
| **GRPCRoute** | Same as HTTPRoute but for gRPC traffic |
| **TLSRoute** | SNI-based TLS routing (passthrough) |
| **TCPRoute / UDPRoute** | L4 routing for raw TCP/UDP |
| **ReferenceGrant** | Permits cross-namespace references (e.g., route in ns-A → service in ns-B) |
| **Envoy Proxy** | CNCF graduated L4/L7 proxy written in C++ |
| **Envoy Gateway** | Kubernetes Gateway API controller using Envoy as the data plane |
| **xDS** | Envoy's dynamic configuration protocol (Listener/Route/Cluster/Endpoint/Secret Discovery) |
| **Control Plane** | Software that watches CRDs and configures the proxy (Envoy Gateway) |
| **Data Plane** | The actual proxy that handles traffic (Envoy Proxy instances) |
| **Policy Attachment** | Gateway API pattern for attaching operational policies to resources via `targetRef` |
| **BackendTrafficPolicy** | Envoy Gateway CRD for backend-facing settings (timeouts, retries, rate limits) |
| **ClientTrafficPolicy** | Envoy Gateway CRD for client-facing settings (request body size, timeouts) |
| **SecurityPolicy** | Envoy Gateway CRD for auth (mTLS, JWT, OIDC, CORS) |
| **EnvoyProxy** | Envoy Gateway CRD to customize the Envoy data-plane deployment |
| **BackendTLSPolicy** | Standard Gateway API CRD for configuring TLS to backends |
| **Listener** | A port+protocol+hostname combination on a Gateway |
| **parentRef** | How an HTTPRoute attaches to a Gateway (or specific listener via sectionName) |
| **backendRef** | A target Service that receives routed traffic |
| **Filter** | Inline transformation on a routing rule (header modification, redirect, rewrite) |
| **CNCF** | Cloud Native Computing Foundation (hosts Kubernetes, Envoy, Istio, Cilium, etc.) |
| **SIG-Network** | Kubernetes Special Interest Group responsible for networking APIs |

---

## References

- [Gateway API Official Documentation](https://gateway-api.sigs.k8s.io/)
- [Gateway API Implementations List](https://gateway-api.sigs.k8s.io/implementations/)
- [Envoy Gateway Documentation](https://gateway.envoyproxy.io/)
- [Envoy Proxy Documentation](https://www.envoyproxy.io/docs/envoy/latest/)
- [MindState Migration Doc](./nginx-to-gateway-api-migration.md) — Our migration journal with all errors and fixes
