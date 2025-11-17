from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from ai.src.agents.finance_agent.api.routes import health , file_route , kpi_route, pdf_route
from ai.src.agents.finance_agent.utils.logger import log

app = FastAPI(
    title="Finance Agent API",
    description="AI-powered financial analysis system with Excel ingestion, KPI calculation, conversational capacity, and PDF reporting.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router)
app.include_router(file_route.router)
app.include_router(kpi_route.router)
app.include_router(pdf_route.router)


log.info("Finance Agent API started successfully")
