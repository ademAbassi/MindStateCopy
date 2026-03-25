# ai/src/agents/fatoora/api/routes/fatoora.py
"""Fatoora AI — Tunisia e-invoicing agent API routes."""

import json
import os
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.fatoora.prompt import FATOORA_SYSTEM_PROMPT
from ai.src.agents.fatoora.services.teif_builder import build_teif_xml
from ai.src.agents.fatoora.services.compliance import validate_invoice
from ai.src.generic_agents.services.llm_factory import create_llm
from ai.src.generic_agents.utils.logger import log

router = APIRouter(prefix="/api/fatoora", tags=["Fatoora AI"])


# ── Schemas ──────────────────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    user_id: str
    conversation_id: str | None = None
    model: str = "Qwen/Qwen3-30B-A3B-Instruct-2507"


class InvoiceData(BaseModel):
    invoice_number: str | None = None
    date: str | None = None
    currency: str = "TND"
    emitter: dict = Field(default_factory=dict)
    client: dict = Field(default_factory=dict)
    lines: list = Field(default_factory=list)
    stamp_duty: float | None = None
    payment_terms: str = "Paiement à 30 jours"


# ── Chat endpoint ────────────────────────────────────────

@router.post("/chat")
async def fatoora_chat(req: ChatRequest):
    """Chat with Fatoora AI — streaming NDJSON response."""
    log.info(f"[FATOORA] Chat from user={req.user_id}, model={req.model}")

    llm = create_llm(req.model, temperature=0.3)

    from langchain_core.messages import SystemMessage, HumanMessage

    messages = [
        SystemMessage(content=FATOORA_SYSTEM_PROMPT),
        HumanMessage(content=req.message),
    ]

    async def stream():
        # Emit start
        yield json.dumps({"type": "stream", "content": ""}) + "\n"
        try:
            full_response = ""
            async for chunk in llm.astream(messages):
                token = chunk.content if hasattr(chunk, "content") else str(chunk)
                if token:
                    full_response += token
                    yield json.dumps({"type": "stream", "content": token}) + "\n"

            # Emit done
            yield json.dumps({"type": "done", "full_response": full_response}) + "\n"
        except Exception as e:
            log.error(f"[FATOORA] Stream error: {e}")
            yield json.dumps({"type": "error", "message": str(e)}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# ── Invoice validation ───────────────────────────────────

@router.post("/validate")
async def validate_invoice_endpoint(invoice: InvoiceData):
    """Validate an invoice against Tunisian e-invoicing rules."""
    issues = validate_invoice(invoice.dict())
    is_compliant = all(i["severity"] != "error" for i in issues)
    return {
        "compliant": is_compliant,
        "issues": issues,
        "total_errors": sum(1 for i in issues if i["severity"] == "error"),
        "total_warnings": sum(1 for i in issues if i["severity"] == "warning"),
    }


# ── TEIF XML generation ─────────────────────────────────

@router.post("/generate-xml")
async def generate_teif_xml(invoice: InvoiceData):
    """Generate TEIF XML from structured invoice data."""
    data = invoice.dict()

    # Auto-fill invoice number if missing
    if not data.get("invoice_number"):
        data["invoice_number"] = f"FA-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"

    if not data.get("date"):
        data["date"] = datetime.utcnow().strftime("%Y-%m-%d")

    # Validate first
    issues = validate_invoice(data)
    errors = [i for i in issues if i["severity"] == "error"]

    if errors:
        return {
            "success": False,
            "errors": errors,
            "xml": None,
        }

    # Build XML
    xml_content = build_teif_xml(data)

    return {
        "success": True,
        "invoice_number": data["invoice_number"],
        "xml": xml_content,
        "warnings": [i for i in issues if i["severity"] == "warning"],
    }
