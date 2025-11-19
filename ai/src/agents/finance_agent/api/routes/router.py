from fastapi import APIRouter
from ai.src.agents.finance_agent.api.routes.file_route import router as file_router
from ai.src.agents.finance_agent.api.routes.kpi_route import router as kpi_router
from ai.src.agents.finance_agent.api.routes.pdf_route import router as pdf_router
from ai.src.agents.finance_agent.api.routes.health import router as health_router

finance_router = APIRouter(prefix="/finance", tags=["Finance Agent"])

finance_router.include_router(health_router)
finance_router.include_router(file_router)
finance_router.include_router(kpi_router)
finance_router.include_router(pdf_router)