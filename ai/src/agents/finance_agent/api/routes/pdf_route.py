from fastapi import APIRouter
from ai.src.agents.finance_agent.services.pdf_service import pdf_service
from ai.src.agents.finance_agent.api.schemas.pdf_schema import PdfGenerateRequest, PdfGenerateResponse

router = APIRouter(prefix="/pdf", tags=["PDF Report"])

@router.post("/generate", response_model=PdfGenerateResponse)
async def generate_pdf_report(request: PdfGenerateRequest):
    pdf_url = pdf_service.generate_pdf_report(
        kpis_input=request.kpis.dict(),
        title=request.title or "Financial KPI Report"
    )
    filename = pdf_url.split("/")[-1].split("?")[0]
    return PdfGenerateResponse(pdf_url=pdf_url, filename=filename)