from fastapi import APIRouter
from ai.src.agents.finance_agent.api.routes.file_route import router as file_router

finance_router = APIRouter(prefix="/finance", tags=["Finance Agent"])

finance_router.include_router(file_router)
