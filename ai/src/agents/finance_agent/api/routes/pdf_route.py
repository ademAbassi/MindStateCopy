import json
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query
from ai.src.agents.finance_agent.services import pdf_service
from ai.src.agents.finance_agent.api.schemas.pdf_schema import PdfGenerateResponse ,PdfGenerateRequest

router = APIRouter(prefix="/api/pdf", tags=["Pdf"])

@router.post("/report", response_model=PdfGenerateResponse)
def generate_pdf_report(request: PdfGenerateRequest):
    try:
        kpis_json = json.dumps(request.kpis.dict())
        pdf_url = pdf_service.generate_pdf_report(
            kpis_input=kpis_json,
            title=request.title
        )
        filename = pdf_url.split("/")[-1].split("?")[0]  # Extract clean name
        return PdfGenerateResponse(pdf_url=pdf_url, filename=filename)
    except Exception as e:
        raise HTTPException(500, f"Report generation failed: {str(e)}")