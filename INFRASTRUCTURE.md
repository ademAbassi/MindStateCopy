# MindState AI Platform - Infrastructure & Architecture Summary

**Generated:** January 22, 2026  
**Project:** MindState AI Platform  
**Version:** Current Production State

---

## Table of Contents

1. [Overview](#overview)
2. [Service Architecture](#service-architecture)
3. [Infrastructure Setup](#infrastructure-setup)
4. [Deployment Environments](#deployment-environments)
5. [Database Architecture](#database-architecture)
6. [Authentication & Security](#authentication--security)
7. [Cloud Providers](#cloud-providers)
8. [Monitoring & Observability](#monitoring--observability)
9. [Technology Stack](#technology-stack)
10. [Network Architecture](#network-architecture)

---

## Overview

MindState AI is a multi-tenant AI platform built on a **3-tier microservices architecture** with specialized AI agents for various domains including banking, legal, recruitment, travel, and government workflows. The platform leverages modern cloud-native technologies and is deployed across multiple cloud providers (AWS, Azure, Hetzner) using Kubernetes orchestration.

### Key Characteristics
- **Polyglot Architecture**: Python (FastAPI), Node.js (NestJS), React (TypeScript)
- **AI-First Design**: LangChain-based agents with OpenAI, Mistral, and Groq models
- **Cloud-Native**: Containerized services with Kubernetes orchestration
- **Multi-Cloud**: Supports AWS EKS, Azure AKS, and Hetzner Cloud
- **GitOps**: ArgoCD for automated deployments
- **Enterprise Auth**: Keycloak-based SSO with OpenID Connect

---

## Service Architecture

### Core Services

#### 1. AI Service (Python/FastAPI)
**Location:** `ai/`  
**Port:** 8000  
**Tech Stack:** Python 3.14, FastAPI, LangChain, Uvicorn

**Purpose:**  
Core AI/LLM engine hosting 12+ specialized agents for different business domains.

**Key Dependencies:**
- **LLM Providers**: OpenAI, Mistral AI, Groq
- **Frameworks**: LangChain (core, openai, community, experimental)
- **Database**: PostgreSQL (SQLAlchemy, Alembic, psycopg2)
- **Vector DB**: Qdrant (qdrant-client)
- **Object Storage**: MinIO (minio)
- **Automation**: Selenium, Playwright, Chromium
- **Search**: Tavily (web search API)
- **Document Processing**: PyPDF, python-docx, pandas, reportlab, beautifulsoup4

**Specialized AI Agents:**
1. **Generic Agents** - Configurable LangChain agents with tools (web search, code interpreter, file search)
2. **Bank Chat Agent** - RAG-based banking customer support assistant
3. **Finance Agent** - Financial data analysis and insights
4. **Legal Agent** - Legal document analysis and contract review (v1 + v2)
5. **Recruiter Agent** - CV matching and job description analysis
6. **Travel Agent** - Amadeus API integration for flight/hotel booking
7. **QA Automation Agent** - Web testing automation (v1: Selenium, v2: MCP Chrome DevTools)
8. **Smart Docs** - Document intelligence and insights
9. **GovFlow** - Government workflow automation (regular + LangChain versions)
10. **Insight Agent** - Advanced document analytics
11. **Copilot Agent** - General-purpose AI assistant
12. **Translator** - Multi-language translation services

**Docker Configuration:**
```dockerfile
FROM python:3.14
# Multi-stage build with Chrome/Chromium for web automation
# Exposes headless Chrome on port 9222
# Uses Pipenv for dependency management
```

---

#### 2. API Service (Node.js/NestJS)
**Location:** `api/`  
**Port:** 3000  
**Tech Stack:** Node.js 24, NestJS 11, TypeScript 5

**Purpose:**  
Gateway/orchestration layer providing integration with external systems (Temenos banking platform) and auth proxying.

**Key Dependencies:**
- **Framework**: NestJS 11 (core, platform-express, common, config)
- **HTTP Client**: Axios
- **Authentication**: Passport JWT
- **Resilience**: Opossum (circuit breaker pattern)
- **Security**: bcrypt (password hashing)

**Modules:**
- `auth/` - Authentication and authorization
- `llm/` - AI service proxy/orchestration
- `temenos/` - Banking system integration

**Docker Configuration:**
```dockerfile
FROM node:24-alpine
# Uses Yarn for dependency management
# Standard NestJS build process
```

---

#### 3. UI Service (React/Vite)
**Location:** `ui/`  
**Port:** 80 (Nginx)  
**Tech Stack:** React 19, Vite 7, TypeScript 5, TailwindCSS 4

**Purpose:**  
Modern web-based user interface providing chat interfaces, admin panels, and workspace management.

**Key Dependencies:**
- **Auth**: Keycloak JS (OpenID Connect client)
- **Routing**: React Router
- **Animations**: Framer Motion
- **Charts**: Chart.js, Recharts
- **API**: Axios, React Query (TanStack Query)
- **Maps**: Leaflet (for Travel Agent)
- **PDF**: jspdf, @react-pdf/renderer, pdf-lib
- **Markdown**: React Markdown

**Pages:**
- Chat interfaces for each AI agent
- Admin dashboard
- Workspace management
- User settings
- Analytics/insights

**Docker Configuration:**
```dockerfile
# Stage 1: Build (Node 20 Alpine)
FROM node:20-alpine AS build
# Bakes VITE_* environment variables at build time

# Stage 2: Serve (Nginx Alpine)
FROM nginx:alpine
# SPA routing with try_files fallback
```

---

### Supporting Services

#### PostgreSQL
- **Version:** 16
- **Port:** 5432
- **Databases:** `keycloak`, `mindstate`
- **Purpose:** Primary data store for users, workspaces, conversations, and auth data

#### Qdrant (Vector Database)
- **Port:** 6333
- **Purpose:** Semantic search, embeddings storage for RAG pipelines
- **Collection:** `embeddings`

#### MinIO (Object Storage)
- **Ports:** 9000 (S3 API), 9001 (Console)
- **Bucket:** `mindstate`
- **Purpose:** File uploads, document storage, generated reports
- **Credentials:** `adminmindstate` / `admin@MindState_2025`

#### Keycloak (Identity Provider)
- **Port:** 8080
- **Realm:** `mindstate`
- **Clients:** `mindstate-ui`, `mindstate-backend`
- **Purpose:** Single Sign-On, user management, OAuth2/OIDC
- **Custom Theme:** MindState branding

---

## Infrastructure Setup

### Containerization Strategy

**Docker Multi-Stage Builds:**
- **AI Service**: Python base → Install Chrome → Install dependencies → Configure headless browser
- **API Service**: Node Alpine → Install deps → Build TypeScript → Run production
- **UI Service**: Build stage (Vite) → Production stage (Nginx static files)

**Image Registry:**  
GitHub Container Registry (GHCR) - `ghcr.io/mindstateai/*`

---

### Orchestration

#### Development Environment (Docker Compose)

**File:** `infra/dev/docker-compose.yml`

**Services:**
```yaml
- qdrant:6333          # Vector database
- postgres:5432        # PostgreSQL 16
- keycloak:8080        # Identity provider
- minio:9000/9001      # S3-compatible storage
- ai:8000              # AI service
- api:3000             # API gateway
- ui:80                # React UI
```

**Volumes:**
- `pg_data` - PostgreSQL persistence
- `minio_data` - Object storage
- `qdrant_data` - Vector database

**Initialization:**
- Custom PostgreSQL init scripts at `infra/postgres/initdb/`
- Automatic creation of `keycloak` and `mindstate` databases
- User roles and permissions setup
- Keycloak realm auto-import from `infra/dev/keycloak/realms/mindstate-realm.json`

**Environment Files:**  
`infra/dev/envs/` - `.env.ai`, `.env.ui`, `.env.api`

---

#### Production Environment (Kubernetes/Helm)

**Helm Chart:** `infra/k8s/charts/mindstate-stack/`  
**Namespace:** `mindstate-ai`

**Architecture:**
- **Umbrella Chart Pattern**: Single parent chart managing all sub-charts
- **Sub-Charts:**
  - `ai`, `ui`, `api` - Application services
  - `postgres`, `qdrant`, `minio` - Data layer
  - `keycloak` - Authentication
  - `cert-manager` - TLS automation
  - `monitoring` - VictoriaMetrics + Grafana
  - `ocr` - OCR service

**Kubernetes Features:**

**Horizontal Pod Autoscaling (HPA):**
```yaml
AI Service:
  minReplicas: 1
  maxReplicas: 5
  targetCPUUtilization: 70%
  targetMemoryUtilization: 3Gi
```

**Rolling Updates:**
```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 0
    maxUnavailable: 1
```

**Health Probes:**
- Readiness: `GET /health`
- Liveness: Periodic health checks

**Resource Limits:**
| Service | CPU (min-max) | Memory (min-max) |
|---------|---------------|------------------|
| AI      | 1-2 cores     | 2-4 GiB          |
| UI      | 500m-2 cores  | 1-2 GiB          |
| API     | 500m-1 core   | 512 MiB - 1 GiB  |
| Postgres| 500m-2 cores  | 1-2 GiB          |

**Persistent Storage:**
- `postgres-pvc` - Database persistence
- StorageClass: Default cluster storage class

**Image Pull Secrets:**
- `ghcr-creds` - GitHub Container Registry authentication
- Located at `infra/k8s/ghcr-creds-secret.yaml`

---

## Deployment Environments

### Development

**Access:** `http://localhost:*`

**Services:**
| Service    | URL                    | Purpose              |
|------------|------------------------|----------------------|
| UI         | http://localhost:80    | Web interface        |
| AI         | http://localhost:8000  | AI API + docs        |
| API        | http://localhost:3000  | Gateway API          |
| Keycloak   | http://localhost:8080  | Auth server          |
| PostgreSQL | localhost:5432         | Database             |
| MinIO      | http://localhost:9001  | Storage console      |
| Qdrant     | http://localhost:6333  | Vector DB dashboard  |

**Key Features:**
- Hot reload for development
- Direct port mapping to localhost
- Keycloak dev mode with auto-realm import
- Custom theme: `/opt/keycloak/themes/mindstate`
- Database auto-initialization with test data

**Environment Management:**
```bash
infra/dev/envs/
├── .env.ai       # AI service config
├── .env.ui       # UI build-time vars
└── .env.api      # API service config
```

---

### Production

**GitOps:** ArgoCD-based continuous deployment

**Domains:**
- `https://ai.mindstate.tech` - AI Service API
- `https://app.mindstate.tech` - Web UI
- `https://auth.mindstate.tech` - Keycloak public
- `https://admin-auth.mindstate.tech` - Keycloak admin
- `https://argocd.mindstate.tech` - ArgoCD dashboard

**Cloud Providers:**

#### AWS EKS
**Location:** `infra/prod/Aws/terraform/eks/`  
**Configuration:**
```hcl
Cluster: mindstate-eks
Region: (configured in Terraform)
Node Type: t3.small (x2)
Networking: Private subnets
API Endpoint: Private
IRSA: Enabled (IAM roles for service accounts)
```

#### Azure AKS
**Location:** `infra/prod/Azure/terraform/aks/`  
**Configuration:**
```hcl
Cluster: mindstate-aks
Node Type: Standard_D2s_v3 (x2)
Networking: Azure CNI Overlay
Private Cluster: Yes
DNS: Private DNS Zone integration
Identity: User-assigned managed identity
```

#### Hetzner Cloud
**Location:** `infra/prod/hetzner/cluster-api/`  
**Configuration:**
```yaml
Cluster: mindstate-hetzner
Region: nbg1 (Nuremberg)
Kubernetes: v1.29
Network: 10.0.0.0/16
Pod CIDR: 10.244.0.0/16
Management: Cluster API
```

---

### GitOps (ArgoCD)

**Application Manifest:** `infra/prod/argocd/mindstate-app.yaml`

**Configuration:**
```yaml
Repository: https://github.com/MindStateAI/app.git
Branch: develop
Path: infra/k8s/charts/mindstate-stack
Sync Policy:
  - Automated
  - Self-Heal: true
  - Prune: true
  - CreateNamespace: true
```

**Features:**
- Automated deployments on Git push
- Self-healing (automatically fixes drift)
- Automatic pruning of removed resources
- TLS ingress with Let's Encrypt

**Access:**
- URL: `https://argocd.mindstate.tech`
- Ingress class: `nginx`
- TLS: Cert-Manager automated

---

## Database Architecture

### PostgreSQL Schema

**Connection String:**  
`postgresql://mindstate:mindstate_password@postgres:5432/mindstate`

**Databases:**

#### 1. `keycloak` Database
**Owner:** `keycloak_user`  
**Purpose:** Keycloak authentication data  
**Tables:** Managed by Keycloak (realms, users, clients, sessions, tokens)

#### 2. `mindstate` Database
**Owner:** `mindstate`  
**Purpose:** Application data  
**Schema Management:** Alembic migrations (`ai/migrations/versions/`)

**Key Tables:**

**Platform Core:**
- `users` - User accounts and profiles
- `workspaces` - Multi-tenant workspace isolation
- `clients` - Client/customer records
- `openai_usage` - LLM token usage and cost tracking
- `vector_store_openai_files` - Managed file uploads for OpenAI

**Agent-Specific Tables:**
- `bank_conversations` - Bank chat history
- `travel_clients`, `travel_agent_conversations` - Travel booking data
- `qa_v1_conversations`, `qa_v2_agent_history` - QA automation results
- `legal_agent_conversations` - Legal document analysis
- `finance_agent_*` - Financial analysis data
- `govflow_history` - Government workflow tracking
- `insight_agent_conversations` - Document insights
- `benchmark_chat` - Performance benchmarking

**LangChain Integration:**
- `langchain_checkpoints` - Agent state persistence
- `langchain_vector_metadata` - Vector store metadata

**Migration History:**
```
migrations/versions/
├── 850937704b09_rebuild_database.py (base rebuild)
├── 7a7e5f61d310_add_database_models_for_langchain_.py
├── cd9e3511cfd4_add_workspace_vector_store_openai_file_.py
├── b5faed632a09_add_qa_v1_conversations_table.py
├── 477c36bae1e4_add_qa_v2_conversations_table.py
├── 4f838ebb13a4_add_qa_agent_v2_history_table.py
├── 89ad2559274c_add_bank_conversations_table.py
├── 88d86f3868b2_add_travel_clients_table.py
├── 40d221c750db_add_travel_agent_conversation_tables.py
├── 7cd7e174db13_add_legal_agent_conversations_table.py
├── e8d0716a57b8_add_insight_agent_conversations_table.py
├── ff99c0f7912b_govflow_history.py
├── 4b77f743137f_add_benchmark_chat_table.py
└── 13c8d87ef93d_add_default_worksapce.py
```

---

### Vector Database (Qdrant)

**Configuration:**
- **Port:** 6333
- **Collection Name:** `embeddings`
- **Vector Dimensions:** 1536 (OpenAI text-embedding-ada-002)
- **Distance Metric:** Cosine similarity

**Use Cases:**
- Semantic search across documents
- RAG (Retrieval-Augmented Generation) for agents
- Document similarity matching
- Contextual information retrieval

**Client:** `qdrant-client` (Python SDK)

---

### Object Storage (MinIO)

**Configuration:**
```
S3 API: port 9000
Console: port 9001
Access Key: adminmindstate
Secret Key: admin@MindState_2025
Default Bucket: mindstate
```

**Stored Content:**
- User-uploaded documents (PDF, DOCX, TXT)
- Generated reports and analytics
- Agent-generated artifacts
- Temporary files for processing

**S3 Compatibility:**  
Full AWS S3 API compatibility - can swap with AWS S3 in production

---

## Authentication & Security

### Keycloak Identity Provider

**Realm:** `mindstate`

**Clients:**

1. **mindstate-ui** (Public Client)
   - **Type:** Public (browser-based)
   - **Protocol:** OpenID Connect
   - **Redirect URIs:** Frontend URLs
   - **Web Origins:** Configured for CORS

2. **mindstate-backend** (Confidential Client)
   - **Type:** Confidential (server-to-server)
   - **Client Secret:** `ztiPetzC0sdh4zdjbkgzdPsotZAIWdug`
   - **Service Account:** Enabled
   - **Token Introspection:** RFC 7662

**Admin Credentials:**
```
Username: adminmindstate
Password: admin@MindState_2025
```

**Custom Theme:**  
Location: `/opt/keycloak/themes/mindstate`  
Source: `infra/themes/mindstate/`

---

### Security Architecture

#### Authentication Flow
```
1. User → UI: Login request
2. UI → Keycloak: Redirect to auth endpoint
3. Keycloak: User authenticates
4. Keycloak → UI: Return JWT token (ID token + Access token)
5. UI → AI/API: Attach Bearer token to requests (Axios interceptor)
6. AI Service: Validate token via Keycloak introspection
7. AI Service: Extract user context from token payload
8. AI Service: Process request with user context
```

#### Middleware Security

**KeycloakIntrospectionMiddleware** (`ai/src/keycloak_client.py`)
- **Standard:** RFC 7662 Token Introspection
- **Behavior:** Validates every request against Keycloak
- **Whitelisted Paths:** `/docs`, `/openapi.json`, `/health`
- **Token Format:** Bearer tokens only
- **Timeout:** Configurable HTTP timeout

**CORS Configuration:**
- Development: `localhost:*` origins allowed
- Production: Specific domain whitelist
- Credentials: Allowed for cookie-based sessions

**OpenAI Usage Tracking Middleware:**
- Logs all LLM API calls to database
- Tracks: `user_id`, `model`, `input_tokens`, `output_tokens`, `cost_usd`, `timestamp`
- Cost calculation: `ai/src/utils/openai_cost_calculator.py`

---

### API Key Management

**Environment-based Secrets:**
```bash
# LLM Providers (per-agent isolation)
OPENAI_API_KEY_BANK_CHAT
OPENAI_API_KEY_RECRUITER
OPENAI_API_KEY_FINANCE
OPENAI_API_KEY_TRAVEL
OPENAI_API_KEY_LEGAL
OPENAI_API_KEY_GOVFLOW
MISTRAL_API_KEY
GROQ_API_KEY

# Search & Tools
TAVILY_API_KEY

# Travel Integration
AMADEUS_CLIENT_ID
AMADEUS_CLIENT_SECRET

# Microsoft Integration
MICROSOFT_TENANT_ID
MICROSOFT_CLIENT_ID
MICROSOFT_CLIENT_SECRET

# Database
DATABASE_URL

# Keycloak
KEYCLOAK_URL
KEYCLOAK_CLIENT_SECRET
```

**Secret Management:**
- **Development:** `.env` files in `infra/dev/envs/`
- **Production:** Kubernetes Secrets referenced in Helm values
- **Rotation:** Manual rotation via secret updates

---

## Cloud Providers

### Multi-Cloud Strategy

| Provider | Service | Purpose | Management Tool | Status |
|----------|---------|---------|-----------------|--------|
| **AWS** | EKS | Production K8s cluster | Terraform | Active |
| **Azure** | AKS | Production K8s cluster | Terraform | Active |
| **Hetzner** | Cloud K8s | Cost-optimized production | Cluster API | Active |
| **GitHub** | GHCR | Container registry | GitHub Actions | Active |

---

### AWS Infrastructure

**Location:** `infra/prod/Aws/terraform/eks/`

**Resources:**
- **EKS Cluster:** `mindstate-eks`
- **Node Group:** 2x t3.small instances
- **Networking:** VPC with private subnets
- **IAM:** IRSA enabled for pod-level permissions
- **API Endpoint:** Private (VPN/bastion access required)

**Terraform Modules:**
```hcl
module "vpc" { ... }
module "eks" { ... }
module "iam" { ... }
```

---

### Azure Infrastructure

**Location:** `infra/prod/Azure/terraform/aks/`

**Resources:**
- **AKS Cluster:** `mindstate-aks`
- **Node Pool:** 2x Standard_D2s_v3
- **Networking:** Azure CNI Overlay mode
- **Private Cluster:** Yes (with jumpbox for access)
- **DNS:** Private DNS zone integration
- **Identity:** User-assigned managed identity

**Access:**
- Jumpbox VM for cluster access
- Azure AD integration for RBAC

---

### Hetzner Cloud

**Location:** `infra/prod/hetzner/cluster-api/`

**Resources:**
- **Cluster:** `mindstate-hetzner`
- **Region:** nbg1 (Nuremberg, Germany)
- **Kubernetes:** v1.29.x
- **Network:** 10.0.0.0/16 (custom VPC)
- **Pod CIDR:** 10.244.0.0/16
- **Management:** Cluster API (declarative K8s provisioning)

**Cost Optimization:**
- Lower-cost alternative to AWS/Azure
- European data residency
- High-performance dedicated vCPUs

---

### CI/CD Pipeline (GitHub Actions)

**Workflows:**

1. **Manual Deploy** (`.github/workflows/deploy-develop.yml`)
   - **Trigger:** Manual dispatch on `develop` branch
   - **Steps:**
     1. Checkout code
     2. Login to GHCR with `GHCR_TOKEN`
     3. Build multi-platform images (linux/amd64, linux/arm64)
     4. Push to `ghcr.io/mindstateai/ai:latest`, `ghcr.io/mindstateai/ui:latest`
     5. (Optional) Trigger Kubernetes rollout restart

2. **Production Deploy** (`.github/workflows/deploy-main.yml`)
   - **Trigger:** Push to `main` branch
   - **Steps:** Same as above with production tags
   - **ArgoCD Sync:** Automatic via GitOps

**Build Optimizations:**
- Docker Buildx for multi-arch support
- Layer caching for faster builds
- Build arguments for environment-specific configs

---

## Monitoring & Observability

### Monitoring Stack

**Location:** `infra/k8s/charts/mindstate-stack/charts/monitoring/`

**Components:**

1. **VictoriaMetrics** (Time-Series Database)
   - Prometheus-compatible
   - High-performance metrics storage
   - Query endpoint for Grafana

2. **Grafana** (Visualization)
   - Pre-configured dashboards
   - Multi-cluster support
   - Alert visualization

3. **kube-state-metrics**
   - Exposes Kubernetes object metrics
   - Pod, deployment, node statistics
   - Resource utilization

4. **ServiceMonitor** (Prometheus Operator CRD)
   - Scrape target: `mindstate-exporter`
   - Endpoint: `/metrics`
   - Interval: 15 seconds

**Namespace:** `monitoring`

---

### Application Metrics

#### OpenAI Usage Tracking

**Implementation:** `ai/src/clients/openai_middleware.py`

**Tracked Metrics:**
- User ID (who made the request)
- Model (gpt-4, gpt-3.5-turbo, etc.)
- Input tokens (prompt length)
- Output tokens (completion length)
- Cost in USD (calculated per model pricing)
- Timestamp
- Agent type

**Database Table:** `openai_usage`

**Cost Calculator:** `ai/src/utils/openai_cost_calculator.py`
- Per-model pricing table
- Automatic cost calculation
- Historical cost aggregation

---

#### Health Endpoints

**AI Service:**
- `GET /health` - Basic health check
- `GET /docs` - OpenAPI/Swagger UI
- `GET /openapi.json` - OpenAPI schema

**Logging:**
- **Python:** Custom logger at `ai/src/utils/logger.py`
- **NestJS:** Built-in logger with context
- **Nginx:** Access and error logs

---

### Alerting (AlertManager)

**Configuration:** `infra/k8s/charts/mindstate-stack/charts/monitoring/templates/alertmanager-secret.yaml`

**Alert Channels:**
- Configured via Kubernetes secret
- Supports: Email, Slack, PagerDuty, Webhook

**Alert Rules:**
- High CPU/Memory usage
- Pod crash loops
- Service unavailability
- Certificate expiration warnings

---

## Technology Stack

### Complete Stack Overview

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 19, TypeScript 5, Vite 7, TailwindCSS 4, Keycloak JS, React Router, Framer Motion |
| **Backend - AI** | Python 3.14, FastAPI, Uvicorn, Pipenv |
| **Backend - API** | Node.js 24, NestJS 11, TypeScript 5, Express, Yarn |
| **AI/ML** | LangChain, OpenAI (GPT-4, GPT-3.5), Mistral AI, Groq, Tavily |
| **Automation** | Selenium, Playwright, Chromium, Tesseract OCR |
| **Database** | PostgreSQL 16, SQLAlchemy, Alembic |
| **Vector DB** | Qdrant (qdrant-client) |
| **Object Storage** | MinIO (S3-compatible) |
| **Authentication** | Keycloak (OpenID Connect, OAuth2), Passport JWT |
| **Containerization** | Docker, Docker Compose, Multi-stage builds |
| **Orchestration** | Kubernetes 1.29+, Helm 3 |
| **Cloud Platforms** | AWS EKS, Azure AKS, Hetzner Cloud |
| **IaC** | Terraform (AWS/Azure), Cluster API (Hetzner) |
| **GitOps** | ArgoCD |
| **CI/CD** | GitHub Actions, Docker Buildx |
| **Monitoring** | VictoriaMetrics, Grafana, kube-state-metrics, Prometheus |
| **TLS** | Cert-Manager, Let's Encrypt |
| **Web Server** | Nginx (UI reverse proxy) |
| **Document Processing** | PyPDF, python-docx, pandas, reportlab, BeautifulSoup |
| **Charts/Viz** | Chart.js, Recharts |
| **Maps** | Leaflet |

---

### Language Breakdown

```
Python 3.14   → AI Service, agents, automation
TypeScript 5  → API Service (NestJS), UI (React)
JavaScript    → UI components, Vite config
HCL           → Terraform (AWS/Azure)
YAML          → Kubernetes, Helm, ArgoCD, Cluster API
Shell         → Deployment scripts, init scripts
```

---

## Network Architecture

### Development Network

```
Docker Bridge Network (docker-compose)
├── postgres:5432
├── qdrant:6333
├── minio:9000/9001
├── keycloak:8080
├── ai:8000
├── api:3000
└── ui:80
```

**DNS Resolution:** Container name-based (e.g., `postgres`, `keycloak`)

---

### Production Network (Kubernetes)

#### Service Mesh
```
Namespace: mindstate-ai

Internal DNS (cluster.local):
├── postgres.mindstate-ai.svc.cluster.local:5432
├── qdrant.mindstate-ai.svc.cluster.local:6333
├── minio.mindstate-ai.svc.cluster.local:9000
├── keycloak.mindstate-ai.svc.cluster.local:8080
├── ai.mindstate-ai.svc.cluster.local:8000
├── api.mindstate-ai.svc.cluster.local:3000
└── ui.mindstate-ai.svc.cluster.local:80
```

#### Ingress Configuration

**Ingress Controller:** Nginx Ingress Controller

**TLS Termination:** Cert-Manager (Let's Encrypt)

**Routes:**
| Host | Service | Port | TLS |
|------|---------|------|-----|
| `ai.mindstate.tech` | ai-service | 8000 | ✓ |
| `app.mindstate.tech` | ui-service | 80 | ✓ |
| `auth.mindstate.tech` | keycloak | 8080 | ✓ |
| `admin-auth.mindstate.tech` | keycloak | 8080 | ✓ |
| `argocd.mindstate.tech` | argocd-server | 443 | ✓ |

**Certificate Issuer:** `mindstate-letsencrypt-prod` (ClusterIssuer)

---

### Cloud Network Topology

#### AWS
```
VPC: Custom VPC
├── Public Subnets (NAT Gateway, Load Balancer)
├── Private Subnets (EKS nodes, pods)
└── Private API Endpoint (VPN/Bastion access)
```

#### Azure
```
VNet: Custom VNet
├── Subnets (AKS nodes)
├── Private DNS Zone
├── Jumpbox (Bastion alternative)
└── Private Cluster (no public endpoint)
```

#### Hetzner
```
Network: 10.0.0.0/16
├── Pod CIDR: 10.244.0.0/16
└── Public Load Balancer
```

---

## Architecture Diagrams

### High-Level System Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                        External Users                          │
│                    (Web Browsers, Mobile)                      │
└─────────────────────────┬──────────────────────────────────────┘
                          │
                          │ HTTPS
                          │
                ┌─────────▼─────────┐
                │  Load Balancer    │
                │  (Ingress + TLS)  │
                │  Cert-Manager     │
                └─────┬──────┬──────┘
                      │      │
              ┌───────┘      └───────┐
              │                      │
        ┌─────▼──────┐      ┌────────▼────────┐
        │ UI Service │      │   Keycloak      │
        │  (Nginx)   │◄─────┤  (Auth Server)  │
        │   :80      │ Auth │     :8080       │
        └─────┬──────┘      └─────────────────┘
              │
              │ REST API + SSE
              │
        ┌─────▼──────────────────┐
        │    AI Service (8000)   │
        │  + API Gateway (3000)  │
        │                        │
        │  ┌──────────────────┐  │
        │  │ 12+ AI Agents    │  │
        │  │ - Bank Chat      │  │
        │  │ - Legal          │  │
        │  │ - Recruiter      │  │
        │  │ - Travel         │  │
        │  │ - QA Automation  │  │
        │  │ - ... etc        │  │
        │  └──────────────────┘  │
        └──┬───┬────┬──┬─────────┘
           │   │    │  │
    ┌──────┘   │    │  └──────────┐
    │          │    │             │
┌───▼──────┐ ┌─▼────▼──┐ ┌────────▼────────┐
│PostgreSQL│ │ Qdrant  │ │  MinIO (S3)     │
│  :5432   │ │ :6333   │ │  :9000 / :9001  │
│          │ │         │ │                 │
│ • Users  │ │ • Vector│ │ • Documents     │
│ • Agents │ │ • Embed │ │ • Reports       │
│ • Convos │ │ • Search│ │ • Artifacts     │
└──────────┘ └─────────┘ └─────────────────┘
```

---

### Deployment Pipeline

```
┌──────────────┐
│ Developer    │
│ Git Push     │
└──────┬───────┘
       │
       │ Push to develop/main
       │
┌──────▼──────────────┐
│  GitHub Actions     │
│  1. Build images    │
│  2. Push to GHCR    │
└──────┬──────────────┘
       │
       │ Images: ghcr.io/mindstateai/*
       │
┌──────▼──────────────┐
│  ArgoCD (GitOps)    │
│  1. Detect change   │
│  2. Sync Helm chart │
│  3. Apply to K8s    │
└──────┬──────────────┘
       │
       │ kubectl apply
       │
┌──────▼──────────────────────────┐
│  Kubernetes Cluster             │
│  (AWS EKS / Azure AKS / Hetzner)│
│                                 │
│  Rolling Update Strategy        │
│  • Zero downtime               │
│  • Health checks               │
│  • Auto-rollback on failure    │
└─────────────────────────────────┘
```

---

### Data Flow - AI Agent Request

```
1. User sends chat message from UI
   │
   ▼
2. UI attaches Keycloak JWT token (Axios interceptor)
   │
   ▼
3. Request → AI Service /agents/{agent_type}/chat
   │
   ▼
4. KeycloakIntrospectionMiddleware validates token
   │
   ▼
5. Extract user context (user_id, workspace_id)
   │
   ▼
6. Load agent configuration + conversation history (PostgreSQL)
   │
   ▼
7. Retrieve relevant context (Qdrant vector search)
   │
   ▼
8. Build LangChain agent with tools
   │
   ▼
9. Call LLM API (OpenAI/Mistral/Groq)
   │  │
   │  └─► Log usage to openai_usage table
   │
   ▼
10. Stream response back to UI (SSE)
    │
    ▼
11. Save conversation to database
    │
    ▼
12. Store artifacts to MinIO (if any)
    │
    ▼
13. Return final response to user
```

---

## Configuration Management

### Environment Variables

#### Build-Time (UI Service)
```bash
VITE_KEYCLOAK_URL=https://auth.mindstate.tech
VITE_AI_URL=https://ai.mindstate.tech
VITE_API_URL=https://api.mindstate.tech
```
**Note:** Baked into Vite build - immutable after build

---

#### Runtime (AI Service)
```bash
# Database
DATABASE_URL=postgresql://mindstate:password@postgres:5432/mindstate

# Vector Database
QDRANT_URL=http://qdrant:6333
QDRANT_COLLECTION=embeddings

# Object Storage
MINIO_ENDPOINT=minio:9000
MINIO_ACCESS_KEY=adminmindstate
MINIO_SECRET_KEY=admin@MindState_2025
MINIO_BUCKET=mindstate

# Keycloak
KEYCLOAK_URL=http://keycloak:8080
KEYCLOAK_REALM=mindstate
KEYCLOAK_CLIENT_ID=mindstate-backend
KEYCLOAK_CLIENT_SECRET=ztiPetzC0sdh4zdjbkgzdPsotZAIWdug

# LLM APIs (per-agent isolation)
OPENAI_API_KEY_BANK_CHAT=sk-...
OPENAI_API_KEY_RECRUITER=sk-...
OPENAI_API_KEY_FINANCE=sk-...
# ... (one per agent)

MISTRAL_API_KEY=...
GROQ_API_KEY=...
TAVILY_API_KEY=...

# External Integrations
AMADEUS_CLIENT_ID=...
AMADEUS_CLIENT_SECRET=...

# Chrome DevTools (QA Automation v2)
CHROME_REMOTE_URL=http://localhost:9222
```

---

### Service Discovery

**Development:**
- Docker Compose DNS: `http://<service-name>:<port>`
- Example: `http://postgres:5432`, `http://keycloak:8080`

**Production (Kubernetes):**
- Service DNS: `http://<service>.<namespace>.svc.cluster.local:<port>`
- Example: `http://postgres.mindstate-ai.svc.cluster.local:5432`
- Short form: `http://postgres:5432` (within same namespace)

---

## Summary Statistics

### Infrastructure Scale

| Metric | Count |
|--------|-------|
| **Microservices** | 7 (AI, API, UI, Postgres, Qdrant, MinIO, Keycloak) |
| **AI Agents** | 12+ specialized agents |
| **Cloud Providers** | 3 (AWS, Azure, Hetzner) |
| **Kubernetes Clusters** | 3 (multi-cloud) |
| **Programming Languages** | 4 (Python, TypeScript, JavaScript, HCL) |
| **Databases** | 3 (PostgreSQL, Qdrant vector DB, MinIO object store) |
| **Deployment Environments** | 2 (dev, prod) |
| **Container Images** | 3 main services |
| **Helm Charts** | 10+ sub-charts |

---

### Technology Maturity

| Component | Status | Notes |
|-----------|--------|-------|
| **Containerization** | ✅ Production | Multi-stage Docker builds |
| **Orchestration** | ✅ Production | Kubernetes with HPA, health checks |
| **GitOps** | ✅ Production | ArgoCD automated deployments |
| **Monitoring** | ✅ Production | VictoriaMetrics + Grafana |
| **Auth** | ✅ Production | Keycloak SSO with custom theme |
| **TLS** | ✅ Production | Automated Let's Encrypt certs |
| **Multi-Cloud** | ✅ Production | AWS, Azure, Hetzner supported |
| **CI/CD** | ✅ Production | GitHub Actions automated builds |
| **Database Migrations** | ✅ Production | Alembic version control |
| **Cost Tracking** | ✅ Production | OpenAI usage monitoring |

---

## Quick Start Commands

### Development

```bash
# Start all services
cd infra/dev
docker-compose up -d

# View logs
docker-compose logs -f ai

# Stop all services
docker-compose down

# Rebuild after code changes
docker-compose up -d --build ai
```

### Production (kubectl)

```bash
# Deploy via ArgoCD
kubectl apply -f infra/prod/argocd/mindstate-app.yaml

# Manual deployment
helm install mindstate-stack infra/k8s/charts/mindstate-stack \
  --namespace mindstate-ai \
  --create-namespace

# Check pod status
kubectl get pods -n mindstate-ai

# View logs
kubectl logs -f deployment/ai -n mindstate-ai

# Restart service
kubectl rollout restart deployment/ai -n mindstate-ai
```

### Database Migrations

```bash
# Create new migration
cd ai
alembic revision -m "add new table"

# Apply migrations
alembic upgrade head

# Rollback
alembic downgrade -1
```

---

## Troubleshooting

### Common Issues

#### 1. Keycloak Token Validation Fails
**Symptom:** 401 Unauthorized errors  
**Check:**
```bash
# Verify Keycloak is running
curl http://localhost:8080/health

# Check token introspection endpoint
curl -X POST http://keycloak:8080/realms/mindstate/protocol/openid-connect/token/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=mindstate-backend" \
  -d "client_secret=ztiPetzC0sdh4zdjbkgzdPsotZAIWdug" \
  -d "token=<JWT_TOKEN>"
```

#### 2. Database Connection Refused
**Symptom:** `psycopg2.OperationalError`  
**Check:**
```bash
# Verify Postgres is up
docker-compose ps postgres

# Test connection
psql postgresql://mindstate:mindstate_password@localhost:5432/mindstate
```

#### 3. Vector Search Not Working
**Symptom:** No relevant results from RAG  
**Check:**
```bash
# Verify Qdrant collection
curl http://localhost:6333/collections/embeddings

# Check embedding count
curl http://localhost:6333/collections/embeddings/points/count
```

#### 4. MinIO Upload Fails
**Symptom:** File upload errors  
**Check:**
```bash
# List buckets
mc ls local  # requires mc (MinIO client)

# Check bucket policy
mc policy get local/mindstate
```

---

## Next Steps & Recommendations

### Immediate Improvements

1. **Add Metrics Dashboard**
   - Create Grafana dashboards for AI agent performance
   - Track response times, token usage, error rates per agent

2. **Implement Log Aggregation**
   - Deploy ELK stack or Loki for centralized logging
   - Add structured logging with correlation IDs

3. **Enhance Security**
   - Implement network policies in Kubernetes
   - Add Pod Security Standards
   - Enable secret encryption at rest

4. **Cost Optimization**
   - Implement LLM response caching (semantic cache)
   - Add request rate limiting per user
   - Optimize vector search with filters

5. **Disaster Recovery**
   - Implement automated database backups
   - Document restore procedures
   - Test failover scenarios

### Strategic Enhancements

1. **Multi-Region Deployment**
   - Deploy to multiple geographic regions
   - Implement geo-routing for lower latency

2. **Advanced Observability**
   - Add distributed tracing (Jaeger/Tempo)
   - Implement service mesh (Istio/Linkerd)

3. **AI Model Management**
   - Add A/B testing for different LLM models
   - Implement model versioning and rollback

4. **Developer Experience**
   - Add development environment automation (Tilt, Skaffold)
   - Implement local Kubernetes (k3d, kind)

---

**Document Version:** 1.0  
**Last Updated:** January 22, 2026  
**Maintained By:** MindState AI Infrastructure Team  
**Contact:** infrastructure@mindstate.tech

