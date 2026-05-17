# ai/src/main.py
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .agents.recruiter.api.routes import health, cvs, job_descriptions, matches
from .agents.bank_chat.api.routes import rag_admin_routes, chat_routes
from .agents.legal_agent.api.routes import legal_agent_v2
from .agents.govflow.api.router import router as govflow_router
from .agents.govflow_langchain.api.router import router as govflow_langchain_router
from .agents.scrapper.api.routes.tenders import router as scrapper_router
from .agents.scrapper.api.routes.chat import router as scrapper_chat_router
from .agents.scrapper.scheduler import start_scheduler, stop_scheduler
from .generic_agents.services.scheduler_service import (
    start_scheduler as start_automations_scheduler,
    shutdown_scheduler as stop_automations_scheduler,
)
from .routes.trial_scheduler import start_trial_scheduler, stop_trial_scheduler
from .agents.smart_docs.api.routes.documents import router as documents_router
from .agents.qa_automation.v1.api.routes.qa_routes import router as qa_router
from .agents.qa_automation.v2.api.routes.qa_routes import router as qa_router_v2
from .agents.insight_agent.api.routes.insight_agent import router as insight_router
from .agents.travel_agent.api.routes.travel import router as travel_router
from .agents.insurance_agent.api.routes.chat_routes import router as insurance_router

from .clients.llm_middleware import LlmMonitorMiddleware
from .data.db import SessionLocal

from .generic_agents.api.routes import llms, files_v2, agents, chat, conversations as conv_v2, llm_gateway, realtime, teams as agent_teams, contacts as email_contacts, audit as agent_audit, automations as automations_routes, memories as memory_routes

from .platform_core.api.routes import profile
from .platform_core.api.routes import clients, users, workspaces
from .platform_core.api.routes import microsoft_auth
from .platform_core.api.routes import calendar as calendar_routes

from .routes import documents, email_relay, notifications, embed, usage, registration_emails, admin_registrations, public_trial
from .routers import sap_demo
from .routes.introspection import KeycloakIntrospectionMiddleware
from .generic_agents.api.routes.document_download import router as document_download_router
from .generic_agents.api.routes.image_download import router as image_download_router

from .translator.api.routes import router as translator
from .agents.fatoora.api.routes.fatoora import router as fatoora_router
from .agents.playbook.api.routes.playbook import router as playbook_router
from .agents.slides.api.routes.slides import router as slides_router
from .agents.code_builder.api.routes.code_builder import router as code_builder_router
from .agents.amennet.api.auth import router as amennet_auth_router
from .agents.amennet.api.chat import router as amennet_chat_router
from .agents.amennet.api.banking import router as amennet_banking_router

from .utils.logger import log


load_dotenv()

try:
    from .agents.finance_agent_2.api.routes.chat_routes import router as finance_v2_router
    from .agents.finance_agent_2.api.routes.rag_admin_routes import router as finance_rag_router
except ModuleNotFoundError as e:
    finance_v2_router = None
    finance_rag_router = None
    log.warning(f"Finance Agent V2 routes disabled: {e}")


@asynccontextmanager
async def lifespan(app):
    """Start scheduler on app startup, stop on shutdown."""
    start_scheduler()
    start_trial_scheduler()
    try:
        start_automations_scheduler()
    except Exception as e:
        log.warning(f"Automations scheduler failed to start: {e}")

    # Check for embedding dimension mismatch
    try:
        from .agents.bank_chat.utils.embeddings import get_embedding_dim
        from .clients.vector.qdrant_storage import get_collection_dim

        dim_expected = get_embedding_dim()
        dim_actual = get_collection_dim()
        if dim_actual and dim_actual != dim_expected:
            log.warning(
                f"⚠️ EMBEDDING DIMENSION MISMATCH: Qdrant collection has {dim_actual}d vectors "
                f"but current provider expects {dim_expected}d. "
                f"Hit POST /ai/api/bank-agent/rag/reindex to re-embed all documents."
            )
    except Exception as e:
        log.warning(f"Could not check embedding dimensions on startup: {e}")

    yield
    stop_trial_scheduler()
    stop_scheduler()
    try:
        stop_automations_scheduler()
    except Exception:
        pass


app = FastAPI(title="MindState AI FastAPI LLM Engine", lifespan=lifespan)


log.info("Adding CORS middleware")

app.add_middleware(KeycloakIntrospectionMiddleware)
log.info("Adding Keycloak introspection middleware")

# Public static assets (branding logos for email templates, etc.)
# Whitelisted in introspection.py so <img> tags from emails can fetch without auth.
_STATIC_DIR = Path(__file__).parent / "platform_core" / "static"
app.mount("/ai/static", StaticFiles(directory=str(_STATIC_DIR)), name="static")
log.info(f"Static files mounted at /ai/static from {_STATIC_DIR}")

api_router = APIRouter(prefix="/ai")

api_router.include_router(documents.router)
api_router.include_router(email_relay.router)
api_router.include_router(embed.router)
api_router.include_router(notifications.router)
api_router.include_router(usage.router)
api_router.include_router(registration_emails.router)
api_router.include_router(admin_registrations.router)
api_router.include_router(public_trial.router)
log.info("Email Relay API initialized")


# -----------        platform core          -----------
api_router.include_router(users.router)
api_router.include_router(workspaces.router)
api_router.include_router(clients.router)
api_router.include_router(profile.router)
api_router.include_router(calendar_routes.router)
log.info("Platform core API initialized")


# -----------        generic agents         -----------
api_router.include_router(agents.router)
api_router.include_router(llms.router)
api_router.include_router(llm_gateway.router)
api_router.include_router(files_v2.router)
api_router.include_router(chat.router)
api_router.include_router(conv_v2.router)
api_router.include_router(realtime.router)
api_router.include_router(memory_routes.router)
api_router.include_router(agent_teams.router)
api_router.include_router(agent_audit.router)
api_router.include_router(automations_routes.router)
api_router.include_router(automations_routes.public_trigger_router)
api_router.include_router(email_contacts.router)
api_router.include_router(document_download_router)
api_router.include_router(image_download_router)
api_router.include_router(sap_demo.router)
log.info("Generic agents API initialized")


# -----------          translator           -----------
api_router.include_router(translator)
log.info("Translator API initialized")


# -----------   specialized agents routes   -----------
# recruiter agentW
api_router.include_router(health.router)
api_router.include_router(cvs.router)
api_router.include_router(job_descriptions.router)
api_router.include_router(matches.router)
log.info("Recruiter API initialized")

# doc insight agent
api_router.include_router(documents_router)
log.info("Doc Insight Agent API initialized")

# bank chat agent
api_router.include_router(rag_admin_routes.router)
api_router.include_router(chat_routes.router)
log.info("Bank Agent API initialized")

# finance bot agent v2 (with LLM agent)
if finance_v2_router and finance_rag_router:
    api_router.include_router(finance_v2_router)
    api_router.include_router(finance_rag_router)
    log.info("Finance Agent V2 API initialized")

# gov flow agent
api_router.include_router(govflow_router)
log.info("Gov Flow Agent API initialized")

# gov flow langchain agent
api_router.include_router(govflow_langchain_router)
log.info("Gov Flow LangChain Agent API initialized")

# legal agent
api_router.include_router(legal_agent_v2.router)
log.info("Legal Agent API initialized")

# qa automation agent (v1)
api_router.include_router(qa_router)
log.info("QA automation Agent v1 API initialized")

# qa automation agent v2 (MCP-based)
api_router.include_router(qa_router_v2)
log.info("QA automation Agent v2 API initialized")

# insight agent
api_router.include_router(insight_router)
log.info("Insight Agent initialized")

# travel agent
api_router.include_router(travel_router)
log.info("Travel Agent initialized")

# insurance agent
api_router.include_router(insurance_router)
log.info("Insurance Agent initialized")

# scrapper agent
api_router.include_router(scrapper_router)
log.info("Scrapper Job API initialized")
api_router.include_router(scrapper_chat_router)
log.info("Scrapper Chat Agent API initialized")

# Fatoora AI — Tunisia e-invoicing agent (BETA)
api_router.include_router(fatoora_router)
log.info("Fatoora AI (e-invoicing) API initialized")

# Playbook AI — Strategic playbook generator
api_router.include_router(playbook_router)
log.info("Playbook AI API initialized")

# Slides AI — AI-generated slide decks (PDF + PPTX export on client)
api_router.include_router(slides_router)
log.info("Slides AI API initialized")

# Code Builder AI — Nebius Qwen Nova powered code generator (no streaming)
api_router.include_router(code_builder_router)
log.info("Code Builder AI API initialized")

# Amennet (Beta) — Amen Bank AI assistant (demo with own JWT auth, whitelisted in introspection)
api_router.include_router(amennet_auth_router)
api_router.include_router(amennet_chat_router)
api_router.include_router(amennet_banking_router)
log.info("Amennet (Beta) API initialized")


app.include_router(api_router)

# Microsoft OAuth callback — mounted at root level (/ai/auth/microsoft/callback)
# Must be accessible without Keycloak token (Microsoft redirects here)
api_router_public = APIRouter(prefix="/ai")
api_router_public.include_router(microsoft_auth.router)
app.include_router(api_router_public)

app.add_middleware(LlmMonitorMiddleware, db_session_factory=SessionLocal)

import os

# Origins are configurable via the CORS_ORIGINS env var (comma-separated).
# Defaults cover local Docker Compose dev. In prod, set CORS_ORIGINS to the
# real public hostnames (e.g. "https://intelligo.mindstate.tech,https://mindstate.tech").
_default_origins = [
    "http://localhost",
    "http://localhost:80",
    "http://localhost:8080",
    "http://127.0.0.1",
    "http://127.0.0.1:80",
    "http://127.0.0.1:8080",
]
_env_origins = os.getenv("CORS_ORIGINS", "").strip()
origins = (
    [o.strip() for o in _env_origins.split(",") if o.strip()]
    if _env_origins
    else _default_origins
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    expose_headers=["Authorization", "X-Conversation-Id"],
    allow_methods=["*"],
    allow_headers=["*"],
)
