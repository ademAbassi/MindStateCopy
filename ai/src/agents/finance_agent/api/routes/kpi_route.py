from fastapi import APIRouter
from pydantic import BaseModel, Field
from typing import Optional

from ai.src.agents.finance_agent.services.kpi_service import kpi_service
from ai.src.agents.finance_agent.api.schemas.kpi_schema import KpiResponse
from .utils import get_local_path, cleanup_temp_file
from ai.src.agents.finance_agent.services.file_service import file_service

router = APIRouter(prefix="/kpi", tags=["KPI"])

class KpiRequest(BaseModel):
    file_id: str = Field(..., description="File ID from /upload")
    sheet_name: Optional[str] = "Sheet1"

@router.post("/calculate", response_model=KpiResponse)
async def calculate_kpis(request: KpiRequest):
    local_path = get_local_path(request.file_id)

    try:
        processed = file_service.process_financial_file(local_path, request.sheet_name)
        kpis = kpi_service.calculate_kpis(processed, return_dict=True)
        return KpiResponse(**kpis)
    finally:
        cleanup_temp_file(local_path)