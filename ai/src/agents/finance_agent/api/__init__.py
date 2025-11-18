from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
#from src.agents.finance_agent.api.routes import health , file_route , kpi_route, pdf_route
from ai.src.agents.finance_agent.api.routes.file_route import router as file_router
from ai.src.agents.finance_agent.api.routes.kpi_route import router as kpi_router
from ai.src.agents.finance_agent.api.routes.pdf_route import router as pdf_router
from ai.src.agents.finance_agent.api.routes.health import router as health_router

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
app.include_router(health_router)
app.include_router(file_router)
app.include_router(kpi_router)
app.include_router(pdf_router)
app.router.redirect_slashes = True

#log.info("Finance Agent API started successfully")
@app.on_event("startup")
async def startup_event():
    log.info("MindState Finance Agent API is fully ready!")
