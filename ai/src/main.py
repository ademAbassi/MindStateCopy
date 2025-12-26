# ai/src/main.py
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware

from .platform_core.routes import clients, profile, users, workspaces

from .data.db import SessionLocal

from .clients.openai_middleware import OpenAIMonitorMiddleware

from .generic_agents.routes import agents, conversations, llms
from .platform_core.routes import clients, profile, users, workspaces
from .translator.api.routes import router as translator

from .routes import documents, notifications, chat_embed, embed, usage
from .routes.introspection import KeycloakIntrospectionMiddleware

from .agents.finance_agent.api.routes.file_route import router as finance_router
from .agents.recruiter.api.routes import health, cvs, job_descriptions, matches
from .agents.bank_chat.api.routes import agent_routes, rag_admin_routes
from .agents.legal_agent.api.routes import legal_agent
from .agents.govflow.api.router import router as govflow_router
from .agents.govflow_langchain.api.router import router as govflow_langchain_router
from .agents.smart_docs.api.routes.documents import router as documents_router
from .agents.qa_automation.api.routes.qa_routes import router as qa_router

from .agents.smart_docs.utils.logger import log

from dotenv import load_dotenv

load_dotenv()

import logging
logging.basicConfig(level=logging.INFO)


app = FastAPI(title="MindState AI FastAPI LLM Engine")


origins = ["http://localhost", "http://localhost:80", "http://127.0.0.1"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True, 
    expose_headers=["Authorization"],        
    allow_methods=["*"],
    allow_headers=["*"],
)
print("⚙️ Adding CORS middleware")
print("⚙️ Adding Keycloak introspection middleware")
app.add_middleware(KeycloakIntrospectionMiddleware)
api_router = APIRouter(prefix="/ai")

api_router.include_router(agents.router)
api_router.include_router(chat_embed.router)
api_router.include_router(conversations.router)
api_router.include_router(documents.router)
api_router.include_router(embed.router)
api_router.include_router(llms.router)
api_router.include_router(notifications.router)
api_router.include_router(profile.router)
api_router.include_router(usage.router)
api_router.include_router(users.router)
api_router.include_router(workspaces.router)
api_router.include_router(clients.router)

# -----------          translator           -----------
api_router.include_router(translator)


# -----------   specialized agents routes   -----------
# recruiter agent
api_router.include_router(health.router)
api_router.include_router(cvs.router)
api_router.include_router(job_descriptions.router)
api_router.include_router(matches.router)
log.info("AI Recruiter API initialized")


# doc insight agent
api_router.include_router(documents_router)
log.info("AI Doc Insight API initialized")

# bank chat agent
api_router.include_router(agent_routes.router)
api_router.include_router(rag_admin_routes.router)
log.info("Bank chat API initialized")

# finance bot agent
api_router.include_router(finance_router)
log.info("Finance Bot API initialized")

# gov flow agent
api_router.include_router(govflow_router)
log.info("Gov. Flow API initialized")

# gov flow langchain agent
api_router.include_router(govflow_langchain_router)
log.info("Gov. Flow LangChain API initialized")

# legal agent
api_router.include_router(legal_agent.router)
log.info("Legal Agent API initialized")

# qa automation agent
api_router.include_router(qa_router)
log.info("QA automation Agent API initialized")


app.include_router(api_router)

app.add_middleware(OpenAIMonitorMiddleware, db_session_factory=SessionLocal)

