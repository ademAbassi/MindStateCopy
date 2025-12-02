# ai/src/agents/recruiter/api/__init__.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from ai.src.agents.recruiter.api.routes import health, cvs, job_descriptions, matches
from ai.src.agents.recruiter.utils.logger import log

app = FastAPI(
    title="AI Recruiter API",
    description="AI-powered recruitment matching system",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router)
app.include_router(cvs.router)
app.include_router(job_descriptions.router)
app.include_router(matches.router)

log.info("AI Recruiter API initialized")
