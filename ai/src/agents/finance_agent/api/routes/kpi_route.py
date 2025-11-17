
import json
from src.agents.finance_agent.services import kpi_service
from src.agents.finance_agent.services import file_service
from src.agents.finance_agent.api.schemas.kpi_schema import FileUploadResponse ,FileProcessRequest, FileProcessResponse, KpiResponse
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query

from src.agents.finance_agent.api.schemas.file_schema import FileProcessRequest


router = APIRouter(prefix="/api/kpi", tags=["Kpi"])

@router.post("/kpis", response_model=KpiResponse)
def calculate_kpis(request: FileProcessRequest):
    try:
        payload = file_service.process_financial_file(request.file_url, request.sheet_name)
        kpis_json = kpi_service.calculate_kpis(payload)
        return KpiResponse(**json.loads(kpis_json))
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(500, f"KPI calculation failed: {str(e)}")