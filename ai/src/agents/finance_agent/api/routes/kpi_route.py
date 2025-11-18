
import json
from ai.src.agents.finance_agent.services import kpi_service
from ai.src.agents.finance_agent.services import file_service
from ai.src.agents.finance_agent.api.schemas.kpi_schema import KpiResponse
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query
from ai.src.agents.finance_agent.api.schemas.file_schema import FileProcessRequest
import tempfile
import os
from uuid import uuid4

router = APIRouter(prefix="/api/kpi", tags=["Kpi"])

@router.post("/", response_model=KpiResponse)
async def calculate_kpis(file: UploadFile = File(...)):
    """
    Endpoint to upload a financial file (e.g., CSV/Excel), process it, calculate KPIs, and return them.
    This tests the functionalities of kpi_service.calculate_kpis.
    """
    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Empty file")

        # Use original file extension
        ext = os.path.splitext(file.filename)[1] or ".xlsx"
        temp_path = os.path.join(tempfile.gettempdir(), f"{uuid4()}{ext}")
        
        with open(temp_path, "wb") as f:
            f.write(content)

        # Process the file to get normalized records (list of dicts)
        records = file_service.process_financial_file(
            file_path=temp_path,
            sheet_name="Sheet1",  # Adjust if needed
            return_records_only=True
        )

        # Calculate KPIs using the records
        kpis_dict = kpi_service.calculate_kpis(
            file_output=records,
            return_dict=True
        )

        # Cleanup temp file
        os.remove(temp_path)

        # Return as KpiResponse (Pydantic will validate and ignore extra fields)
        return KpiResponse(**kpis_dict)

    except ValueError as ve:
        raise HTTPException(status_code=400, detail=f"Invalid input: {str(ve)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"KPI calculation failed: {str(e)}")