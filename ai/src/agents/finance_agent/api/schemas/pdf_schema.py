# ai/src/agents/finance_agent/api/schemas/pdf_schema.py
from pydantic import BaseModel, HttpUrl, Field
from typing import Optional
from ai.src.agents.finance_agent.api.schemas.kpi_schema import KpiResponse

class PdfGenerateRequest(BaseModel):
    kpis: KpiResponse
    title: Optional[str] = "Financial KPI Report"

class PdfGenerateResponse(BaseModel):
    pdf_url: HttpUrl
    filename: str