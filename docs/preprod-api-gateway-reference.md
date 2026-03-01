# Preprod API Gateway – Quick Reference

**Chart:** `preprod-api-gateway`  
**Implementation:** Envoy Gateway (gateway.envoyproxy.io)  
**Namespace:** `mindstate-preprod`

---

## Resource Inventory

```
preprod-api-gateway/
├── Chart.yaml
├── values.yaml                          # All configurable values
└── templates/
    ├── gateway.yaml                     # GatewayClass + Gateway (8 listeners)
    ├── httproute-redirect.yaml          # HTTP → HTTPS redirect
    ├── httproute-ui.yaml                # /ai/ → FastAPI, /api/ → NestJS, / → React SPA
    ├── httproute-superadmin.yaml        # /superadmin/* routes (mTLS protected)
    ├── httproute-trial.yaml             # trial subdomain (rate limited)
    ├── httproute-keycloak.yaml          # auth + keycloak subdomains → Keycloak
    ├── httproute-minio.yaml             # s3 + minio subdomains → MinIO
    ├── security-policy.yaml             # mTLS for superadmin
    ├── traffic-policies.yaml            # Rate limiting (trial) + global client policy
    └── backend-policy-ai.yaml           # AI backend timeouts + retry
```

## Traffic Flow

```
                    ┌─────────────────────────────────────────┐
                    │         mindstate-gateway               │
                    │   (Envoy Gateway - 8 listeners)         │
                    └──────┬──────┬──────┬──────┬──────┬──────┘
                           │      │      │      │      │
              ┌────────────┤      │      │      │      ├────────────┐
              ▼            ▼      ▼      ▼      ▼      ▼            ▼
          ai.preprod   trial  auth.  keycloak  s3.   minio.
          mindstate    .prep  prep   .preprod  prep  preprod
          .cloud       rod    rod    mindst.   rod   mindst.
              │            │      │      │      │      │
     ┌────┬──┴──┐          │      └──┬───┘      │      │
     ▼    ▼     ▼          ▼         ▼          ▼      ▼
   /ai/  /api/  /         / + /ai/  keycloak  minio  minio
    │     │     │          │         :8080     :9000  :9001
    ▼     ▼     ▼          ▼
   AI   NestJS  UI        UI+AI
  :8000 :3000  :80        :80/:8000
```

## Common Operations

```bash
# View gateway status
kubectl get gateway mindstate-gateway -n mindstate-preprod

# View all routes
kubectl get httproute -n mindstate-preprod

# View policies
kubectl get securitypolicy,backendtrafficpolicy,clienttrafficpolicy -n mindstate-preprod

# Debug a specific route
kubectl describe httproute ui-route -n mindstate-preprod

# View Envoy proxy logs
kubectl logs -l gateway.envoyproxy.io/owning-gateway-name=mindstate-gateway \
  -n envoy-gateway-system --tail=50

# Get external IP
kubectl get gateway mindstate-gateway -n mindstate-preprod \
  -o jsonpath='{.status.addresses[0].value}'
```

## Changing Values

Edit `values.yaml` and re-deploy:

```bash
cd infra/preprod/preprod-charts
helm dependency update .
helm upgrade mindstate-preprod . -n mindstate-preprod
```

Key values:

| Value | Default | Description |
|-------|---------|-------------|
| `hosts.ui` | `ai.preprodmindstate.cloud` | Main UI hostname |
| `hosts.trial` | `trial.preprodmindstate.cloud` | Trial hostname |
| `rateLimiting.trial.requestsPerSecond` | `1` | Trial rate limit |
| `timeouts.ai.request` | `3600s` | AI backend request timeout |
| `services.ai.port` | `8000` | AI backend port |
| `services.api.port` | `3000` | NestJS API port |
