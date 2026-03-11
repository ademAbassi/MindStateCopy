# Privacy Policy & Legal Compliance Plan

## Context

The site `ai.mindstate.tech` has been flagged by Microsoft Edge SmartScreen as unsafe. The root cause is the absence of any privacy policy, terms of service, or data consent mechanism, despite the application collecting extensive personal data including identity documents, financial information, conversations, and voice recordings.

This plan outlines all modifications required to achieve legal compliance and resolve the SmartScreen flag.

---

## Phase 1 - Legal Documents Creation

### 1.1 Privacy Policy

Draft a comprehensive privacy policy covering:

- **Data collected**:
  - Identity: full name, CIN/passport number, date of birth, nationality, gender, marital status, photos of ID documents
  - Contact: email, phone number, physical address
  - Financial: bank account details, income, employment information, fund transfers
  - Documents: uploaded files (PDFs, images, CVs, job descriptions)
  - Conversations: all chat messages sent through the platform
  - Voice: audio recordings via the realtime voice agent
  - Preferences: language, selected bank, selected AI model

- **Purpose of collection** for each data category

- **Third-party data sharing** - disclose that data is sent to:
  - OpenAI (chat processing)
  - Anthropic (chat processing)
  - Mistral AI (chat processing)
  - Groq (chat processing)
  - xAI (chat processing)
  - Google Gemini (chat processing)
  - Microsoft Graph (email relay)
  - Temenos T24 (banking operations)
  - Amadeus (travel search)
  - Tavily (web search)
  - Nominatim / OpenStreetMap (geocoding)
  - OCR API at `ocrayet2.preprodmindstate.cloud` (identity document processing)

- **Data storage**:
  - PostgreSQL database (user data, conversations)
  - MinIO object storage (uploaded files, profile images)
  - Qdrant vector database (document embeddings)
  - Browser localStorage (language preference, selected bank, conversation caches, user ID)

- **Data retention periods**

- **User rights**: access, rectification, deletion, portability, objection

- **Data controller contact information**

### 1.2 Terms of Service

Draft terms covering:

- Service description
- User responsibilities
- Acceptable use policy
- Liability limitations
- Account termination conditions
- Governing law and jurisdiction

### 1.3 Cookie / Storage Notice

Draft a notice covering:

- localStorage keys used: `selectedLanguage`, `selectedBank`, `smart-docs-conversations`, `finance-conversations`, `legal_conversations`, `legal_sessions`, `user_id`
- Keycloak session tokens
- No third-party tracking cookies (positive point)

---

## Phase 2 - Keycloak / Infra Theme Changes

### 2.1 Keycloak Login Page

**File**: `infra/themes/mindstate/login/login.ftl`

Currently no privacy links exist (line 125-127 only has a "Contactez-nous" mailto link).

**Changes**:
- Add footer links to Privacy Policy and Terms of Service below the "Contactez-nous" section
- Links should point to `https://ai.mindstate.tech/privacy-policy` and `https://ai.mindstate.tech/terms-of-service`

### 2.2 Keycloak Registration Page

**File**: `infra/themes/mindstate/login/register.ftl`

Currently no consent mechanism exists (lines 61-63 just have a submit button).

**Changes**:
- Add mandatory checkbox before submit button: "I have read and accept the [Privacy Policy] and [Terms of Service]"
- Add links to both documents
- Add client-side validation to block form submission without checkbox

### 2.3 Keycloak Login Template (Shared)

**File**: `infra/themes/mindstate/login/login.css` (or equivalent stylesheet)

**Changes**:
- Add styles for privacy policy footer links
- Add styles for consent checkbox on registration form

### 2.4 Keycloak Account Page

**File**: `infra/themes/mindstate/account/account.ftl`

**Changes**:
- Add privacy policy link in the account management page

### 2.5 Keycloak Realm Configuration

**Files** (4 copies must all be updated):
- `infra/k8s/charts/keycloak/files/realm-mindstate.json` (prod K8s)
- `infra/dev/keycloak/realm-mindstate.json` (dev docker-compose)
- `infra/prod/keycloak/realm-mindstate.json` (prod standalone)
- `infra/preprod/preprod-charts/preprod-Keycloack/files/realm-mindstate.json` (preprod K8s)

**Changes**:
- Add `termsUrl` to realm config pointing to Terms of Service URL
- Add `privacyUrl` to realm config pointing to Privacy Policy URL  
- These are native Keycloak fields that auto-render links in standard login themes
- Ensure `consentRequired` is set appropriately on clients if needed

### 2.6 Keycloak Email Templates

**Files**:
- `infra/themes/mindstate/email/html/password-reset.ftl`
- `infra/themes/mindstate/email/html/email-verification.ftl`
- `infra/themes/mindstate/email/text/password-reset.ftl`
- `infra/themes/mindstate/email/text/email-verification.ftl`

**Changes**:
- Add privacy policy link in email footers (best practice for compliance)

---

## Phase 3 - Nginx & Ingress Security Headers

### 3.1 UI Nginx Config (Local Development)

**File**: `ui/nginx.conf`

Currently bare-minimum config (lines 1-20) with no security headers.

**Changes** - Add inside `server {}` block:
```nginx
# Security headers
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header X-XSS-Protection "1; mode=block" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(self), geolocation=()" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://*.mindstate.tech https://*.mindstate.cloud wss://*.mindstate.tech;" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

### 3.2 UI Nginx ConfigMap (Production K8s)

**File**: `infra/k8s/charts/ui/templates/configmap-nginx.yaml`

Currently no security headers in the nginx server block (lines 8-56).

**Changes**:
- Add same security headers as 3.1 inside the `server {}` block
- Ensure `Content-Security-Policy` allows the `sub_filter` inline script (line 23) by adding its hash to `script-src`

### 3.3 UI Nginx ConfigMap (Preprod K8s)

**File**: `infra/preprod/preprod-charts/preprod-ui/templates/configmap-nginx.yaml`

Same changes as 3.2 but for preprod environment (domain `ai.preprodmindstate.cloud`).

### 3.4 Kubernetes Ingress Annotations (Production)

**File**: `infra/k8s/charts/ui/ingress-ui.yaml`

Currently only has SSL, proxy, and timeout annotations (lines 6-14).

**Changes** - Add security header annotations:
```yaml
nginx.ingress.kubernetes.io/configuration-snippet: |
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-XSS-Protection "1; mode=block" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

### 3.5 Kubernetes Ingress Annotations (Preprod)

**File**: `infra/preprod/preprod-charts/preprod-ui/ingress-ui.yaml`

Same changes as 3.4 for preprod environment.

### 3.6 Keycloak Ingress

**File**: `infra/k8s/charts/keycloak/keycloak-ingress.yaml`

Currently only has basic SSL annotations (lines 6-10).

**Changes**:
- Add same security header annotations as 3.4
- Important: Keycloak login page also collects credentials and should have security headers

### 3.7 MinIO Ingress

**File**: `infra/k8s/charts/MiniO/minio-ingress.yaml`

**Changes**:
- Add `X-Content-Type-Options: nosniff` to prevent MIME type sniffing on file downloads
- Add proper `Content-Disposition` header handling for file downloads

---

## Phase 4 - Backend CORS & Security Fixes

### 4.1 NestJS API Gateway

**File**: `api/src/main.ts`

Currently wide-open CORS at line 6: `app.enableCors()`

**Changes**:
- Replace with explicit origin whitelist:
  ```typescript
  app.enableCors({
    origin: ['https://ai.mindstate.tech', 'https://ai.preprodmindstate.cloud'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    credentials: true,
  });
  ```
- Add `helmet` middleware for security headers
- Fix hardcoded JWT secret fallback `'supersecret'` in `api/src/auth/jwt.strategy.ts` line 11

### 4.2 FastAPI AI Backend - Main App

**File**: `ai/src/main.py`

Currently CORS origins only allow localhost (lines 41-46).

**Changes**:
- Add production domains to CORS origins:
  ```python
  origins = [
      "https://ai.mindstate.tech",
      "https://ai.preprodmindstate.cloud",
      "http://localhost",
      "http://localhost:80",
  ]
  ```
- Add security response headers middleware

### 4.3 FastAPI AI Backend - Recruiter Sub-App

**File**: `ai/src/agents/recruiter/api/__init__.py`

Currently has `allow_origins=["*"]` at line 18 (wide open).

**Changes**:
- Replace `"*"` with explicit origin list matching 4.2

### 4.4 Remove Token Logging

**Files**:
- `ui/src/api/client/apiClient.ts` lines 12-13 - remove `console.log` of Bearer token
- `ai/src/clients/keycloak/keycloak_client.py` line 60 - remove token logging

---

## Phase 5 - UI Application Changes

### 5.1 New Routes

**File**: `ui/src/App.tsx`

Add two publicly accessible routes (no auth required):
- `/privacy-policy`
- `/terms-of-service`

### 5.2 New Page Components

Create:
- `ui/src/components/Legal/PrivacyPolicyPage.tsx`
- `ui/src/components/Legal/TermsOfServicePage.tsx`

These pages must be accessible without authentication so users can read them before logging in or registering.

### 5.3 App Layout / Footer

**File**: `ui/src/App.tsx` or shared layout component

- Add persistent footer links to Privacy Policy and Terms of Service visible across the app

### 5.4 Profile Page

**File**: `ui/src/components/Profile/ProfilePage.tsx`

- Add privacy policy link near the profile form

### 5.5 Bank Account Opening Forms

**Files**:
- `ui/src/components/Specialized/BankChat/STBForm.tsx` (line 1637 has existing "conditions" text)
- `ui/src/components/Specialized/BankChat/BHFormOcr.tsx` (line 82 has existing "conditions" validation)
- `ui/src/components/Specialized/BankChat/FormulaireATB.tsx` (line 2684 has existing consent text)
- `ui/src/components/Specialized/BankChat/MAREForm.tsx`

**Changes**:
- Add explicit consent checkbox referencing the privacy policy
- Update existing "conditions" text to link to the actual privacy policy document

### 5.6 OCR Card Scanner

**File**: `ui/src/components/Specialized/OCRCardScanner.tsx`

**Changes**:
- Add consent notice before scanning identity documents
- Disclose that images are sent to external OCR API (`ocrayet2.preprodmindstate.cloud`)

### 5.7 Chat Interfaces

**File**: `ui/src/components/Conversation/ChatInterface.tsx`

**Changes**:
- Add a one-time notice/banner informing users that conversations are processed by third-party AI providers

### 5.8 Insurance Agent Forms

**Files**:
- `ui/src/components/Specialized/InsuranceAgent/ComarOCR.tsx`
- `ui/src/components/Specialized/InsuranceAgent/insurance.tsx`

**Changes**:
- Add privacy consent where client PII is collected

### 5.9 Travel Agent

**File**: `ui/src/api/travel.ts` and related components

**Changes**:
- Add privacy consent where client personal data (name, phone, email) is collected

### 5.10 Google Fonts (External Resource)

**File**: `ui/index.html`

**Changes**:
- Add `crossorigin` attribute to Google Fonts link
- Consider self-hosting fonts to eliminate external dependency (reduces third-party data exposure)

---

## Phase 6 - Data Consent Mechanism (Backend)

### 6.1 Database Schema

**File**: New migration or existing schema in `ai/src/data/`

Create a `user_consent` table:
```sql
CREATE TABLE user_consent (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  policy_version VARCHAR(20) NOT NULL,
  accepted_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ip_address VARCHAR(45),
  user_agent TEXT
);
```

### 6.2 Backend API Endpoints

**Files**:
- `ai/src/platform_core/api/routes/users.py` - add consent endpoints
- `ai/src/platform_core/api/schema/users.py` - add consent fields

New endpoints:
- `GET /ai/users/me/consent` - check if user has accepted current policy version
- `POST /ai/users/me/consent` - record user consent acceptance

### 6.3 Frontend Consent Modal

**File**: New component `ui/src/components/Legal/ConsentModal.tsx`

- On first login (or after policy update), display a modal requiring users to accept
- Block app usage until consent is given
- Call backend consent API on acceptance

### 6.4 Keycloak Provider Integration

**File**: `ui/src/auth/KeycloakProvider.tsx`

- After successful authentication, check consent status via API
- If not accepted, show ConsentModal before rendering app

---

## Phase 7 - Docker & Build Changes

### 7.1 UI Dockerfile

**File**: `ui/Dockerfile`

No changes needed for privacy compliance, but ensure the `nginx.conf` (line 46) picks up the security headers added in Phase 3.1.

### 7.2 Docker Compose (Dev)

**File**: `infra/dev/docker-compose.yml`

**Changes**:
- Ensure Keycloak realm import (line 51) uses updated `realm-mindstate.json` with privacy/terms URLs
- Hardcoded credentials at lines 38-39, 65-66 should be moved to `.env` file (security hygiene)

### 7.3 Keycloak Theme Volume Mount

**File**: `infra/dev/docker-compose.yml` line 53

Already mounts `../themes/mindstate:/opt/keycloak/themes/mindstate:rw` - no change needed, updated FTL templates will be picked up automatically.

### 7.4 K8s Theme ConfigMap

**File**: `infra/k8s/charts/keycloak/templates/theme-configmap.yaml`

**Changes**:
- Ensure updated Keycloak theme files (login.ftl, register.ftl) are included in the ConfigMap
- Verify the ConfigMap is mounted correctly in the Keycloak deployment

### 7.5 Exposed Secrets in Git

**Files with hardcoded production secrets** (critical security issue):
- `ai/.env` - 17+ API keys exposed
- `api/.env` and `api/.env.production` - JWT secrets, Temenos credentials
- `infra/dev/envs/.env.ai` - dev AI secrets
- `infra/prod/envs/.env.ai` - **production** AI secrets
- `infra/dev/docker-compose.yml` - Keycloak admin password (line 39), MinIO credentials (lines 65-66)
- `infra/k8s/charts/keycloak/files/realm-mindstate.json` - Keycloak client secret (line 237), Microsoft OAuth credentials (lines 273-274)
- `infra/k8s/charts/keycloak/keycloak-admin-secret.yaml` - admin credentials
- `infra/k8s/charts/keycloak/postgres-secret.yaml` - database password
- `infra/k8s/charts/MiniO/minio-secret.yaml` - MinIO credentials
- `infra/k8s/charts/ai/secret-ai.yaml` - AI service secrets

**Changes**:
- Rotate ALL exposed credentials immediately
- Add all `.env` files and secret YAMLs to `.gitignore`
- Use sealed-secrets, SOPS, or external-secrets-operator for K8s secrets
- Remove secrets from git history using `git filter-repo` or BFG Repo Cleaner

---

## Phase 8 - Post-Deployment

### 8.1 Microsoft SmartScreen Re-review

After deploying all changes:
1. Go to https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site-guest
2. Submit `ai.mindstate.tech` as incorrectly flagged
3. Microsoft typically reviews within 24-48 hours

### 8.2 Verification Checklist

- [ ] Privacy policy accessible at `https://ai.mindstate.tech/privacy-policy` (no auth required)
- [ ] Terms of service accessible at `https://ai.mindstate.tech/terms-of-service` (no auth required)
- [ ] Keycloak login page shows privacy/terms links
- [ ] Keycloak registration page has consent checkbox
- [ ] All bank forms have updated consent checkboxes
- [ ] OCR scanner shows data processing notice
- [ ] Chat interface shows third-party AI notice
- [ ] Security headers present on all responses (check via browser DevTools > Network)
- [ ] CORS restricted to allowed origins only
- [ ] PDF downloads not blocked by Edge SmartScreen
- [ ] Consent modal appears on first login
- [ ] Token logging removed from browser console
- [ ] Email templates include privacy policy link
- [ ] No secrets remain in git-tracked files

### 8.3 Edge-Specific Testing

- Test in Microsoft Edge (Chromium) to confirm SmartScreen warning is gone
- Test PDF downloads (BH_Ouverture_Compte_Miladi.pdf, etc.) are no longer blocked
- Test in InPrivate/Incognito mode to ensure fresh session behavior

---

## Summary of All Files to Modify

### Infra - Keycloak Themes (6 files)
| File | Change |
|------|--------|
| `infra/themes/mindstate/login/login.ftl` | Add privacy/terms footer links |
| `infra/themes/mindstate/login/register.ftl` | Add consent checkbox |
| `infra/themes/mindstate/account/account.ftl` | Add privacy link |
| `infra/themes/mindstate/email/html/password-reset.ftl` | Add privacy link in footer |
| `infra/themes/mindstate/email/html/email-verification.ftl` | Add privacy link in footer |
| `infra/themes/mindstate/email/text/*.ftl` | Add privacy link in footer |

### Infra - Keycloak Realm Config (4 copies)
| File | Change |
|------|--------|
| `infra/k8s/charts/keycloak/files/realm-mindstate.json` | Add termsUrl, privacyUrl |
| `infra/dev/keycloak/realm-mindstate.json` | Add termsUrl, privacyUrl |
| `infra/prod/keycloak/realm-mindstate.json` | Add termsUrl, privacyUrl |
| `infra/preprod/preprod-charts/preprod-Keycloack/files/realm-mindstate.json` | Add termsUrl, privacyUrl |

### Infra - Nginx Configs (3 files)
| File | Change |
|------|--------|
| `ui/nginx.conf` | Add security headers |
| `infra/k8s/charts/ui/templates/configmap-nginx.yaml` | Add security headers |
| `infra/preprod/preprod-charts/preprod-ui/templates/configmap-nginx.yaml` | Add security headers |

### Infra - K8s Ingress (4+ files)
| File | Change |
|------|--------|
| `infra/k8s/charts/ui/ingress-ui.yaml` | Add security header annotations |
| `infra/preprod/preprod-charts/preprod-ui/ingress-ui.yaml` | Add security header annotations |
| `infra/preprod/preprod-charts/preprod-ui/ingress-ui-trial.yaml` | Add security header annotations |
| `infra/preprod/preprod-charts/preprod-ui/ingress-ui-superadmin.yaml` | Add security header annotations |
| `infra/k8s/charts/keycloak/keycloak-ingress.yaml` | Add security header annotations |
| `infra/k8s/charts/MiniO/minio-ingress.yaml` | Add content-type header |

### Infra - Docker / Secrets
| File | Change |
|------|--------|
| `infra/dev/docker-compose.yml` | Move hardcoded credentials to .env |
| `infra/k8s/charts/keycloak/templates/theme-configmap.yaml` | Verify updated themes included |
| Multiple secret files | Rotate all credentials, add to .gitignore |

### Backend - API Gateway (2 files)
| File | Change |
|------|--------|
| `api/src/main.ts` | Restrict CORS, add helmet |
| `api/src/auth/jwt.strategy.ts` | Remove hardcoded 'supersecret' fallback |

### Backend - AI Service (3 files)
| File | Change |
|------|--------|
| `ai/src/main.py` | Add prod domains to CORS, add security middleware |
| `ai/src/agents/recruiter/api/__init__.py` | Restrict CORS from `"*"` |
| `ai/src/clients/keycloak/keycloak_client.py` | Remove token logging |

### Backend - New (2 files)
| File | Change |
|------|--------|
| `ai/src/platform_core/api/routes/users.py` | Add consent endpoints |
| `ai/src/platform_core/api/schema/users.py` | Add consent schema |

### Frontend - UI (14+ files)
| File | Change |
|------|--------|
| `ui/src/App.tsx` | Add public routes, footer links |
| `ui/src/auth/KeycloakProvider.tsx` | Add consent check after auth |
| `ui/src/api/client/apiClient.ts` | Remove token console.log |
| `ui/src/components/Profile/ProfilePage.tsx` | Add privacy link |
| `ui/src/components/Conversation/ChatInterface.tsx` | Add third-party AI notice |
| `ui/src/components/Specialized/OCRCardScanner.tsx` | Add data processing consent |
| `ui/src/components/Specialized/BankChat/STBForm.tsx` | Update consent checkbox |
| `ui/src/components/Specialized/BankChat/BHFormOcr.tsx` | Update consent checkbox |
| `ui/src/components/Specialized/BankChat/FormulaireATB.tsx` | Update consent checkbox |
| `ui/src/components/Specialized/BankChat/MAREForm.tsx` | Update consent checkbox |
| `ui/src/components/Specialized/InsuranceAgent/ComarOCR.tsx` | Add consent |
| `ui/src/components/Specialized/InsuranceAgent/insurance.tsx` | Add consent |
| `ui/index.html` | Fix Google Fonts or self-host |
| New: `ui/src/components/Legal/PrivacyPolicyPage.tsx` | Privacy policy page |
| New: `ui/src/components/Legal/TermsOfServicePage.tsx` | Terms of service page |
| New: `ui/src/components/Legal/ConsentModal.tsx` | Consent modal component |

---

## Priority Matrix

| Priority | Phase | Description | Impact |
|----------|-------|-------------|--------|
| **P0 - Critical** | Phase 1 | Draft legal documents | Legal compliance foundation |
| **P0 - Critical** | Phase 2 | Keycloak theme + realm changes | Auth pages need privacy links |
| **P0 - Critical** | Phase 5.1-5.2 | UI routes + legal pages | Public-facing compliance |
| **P1 - High** | Phase 3 | Nginx + Ingress security headers | SmartScreen de-listing |
| **P1 - High** | Phase 4 | Backend CORS + security fixes | Attack surface reduction |
| **P1 - High** | Phase 7.5 | Rotate exposed secrets | Active security risk |
| **P2 - Medium** | Phase 5.3-5.10 | UI consent checkboxes + notices | Form-level compliance |
| **P2 - Medium** | Phase 6 | Consent tracking mechanism | Full GDPR/RGPD compliance |
| **P3 - Low** | Phase 7.1-7.4 | Docker/build cleanup | Operational hygiene |
| **P3 - Low** | Phase 8 | Post-deployment verification | Confirm fix |

---

## Estimated Effort

| Phase | Estimated Time |
|-------|---------------|
| Phase 1 - Legal documents | 1-2 days |
| Phase 2 - Keycloak themes + realm | 1 day |
| Phase 3 - Nginx + Ingress headers | 0.5 day |
| Phase 4 - Backend CORS + security | 0.5 day |
| Phase 5 - UI pages + consent integration | 2-3 days |
| Phase 6 - Consent mechanism (backend + frontend) | 1-2 days |
| Phase 7 - Docker/secrets cleanup | 1 day |
| Phase 8 - Post-deployment + verification | 1 day |
| **Total** | **8-11 days** |
