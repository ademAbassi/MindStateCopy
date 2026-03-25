# ai/src/agents/fatoora/api/routes/fatoora.py
"""Fatoora AI — Tunisia e-invoicing agent API routes."""

import json
import os
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.fatoora.prompt import FATOORA_SYSTEM_PROMPT
from ai.src.agents.fatoora.services.teif_builder import build_teif_xml
from ai.src.agents.fatoora.services.compliance import validate_invoice
from ai.src.agents.fatoora.services.pdf_generator import generate_invoice_pdf
from ai.src.generic_agents.services.llm_factory import create_llm
from ai.src.generic_agents.utils.logger import log

router = APIRouter(prefix="/api/fatoora", tags=["Fatoora AI"])

# ── Storage directories ─────────────────────────────────
FATOORA_DATA_DIR = Path("/tmp/fatoora_data")
FATOORA_LOGOS_DIR = FATOORA_DATA_DIR / "logos"
FATOORA_SETTINGS_DIR = FATOORA_DATA_DIR / "settings"
FATOORA_INVOICES_DIR = FATOORA_DATA_DIR / "invoices"

for d in [FATOORA_LOGOS_DIR, FATOORA_SETTINGS_DIR, FATOORA_INVOICES_DIR]:
    d.mkdir(parents=True, exist_ok=True)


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
    payment_terms: str = "Paiement \u00e0 30 jours"


class CompanySettings(BaseModel):
    company_name: str = ""
    address: str = ""
    tax_id: str = ""
    phone: str = ""
    email: str = ""
    bank_name: str = ""
    bank_rib: str = ""
    default_payment_terms: str = "Paiement \u00e0 30 jours"
    default_vat_rate: float = 19.0


# ── Helper: load company settings ────────────────────────

def _load_settings(user_id: str) -> dict:
    path = FATOORA_SETTINGS_DIR / f"{user_id}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def _save_settings(user_id: str, data: dict):
    path = FATOORA_SETTINGS_DIR / f"{user_id}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def _get_logo_path(user_id: str) -> str | None:
    for ext in ("png", "jpg", "jpeg", "svg", "webp"):
        p = FATOORA_LOGOS_DIR / f"{user_id}.{ext}"
        if p.exists():
            return str(p)
    return None


# ── Chat endpoint ────────────────────────────────────────

@router.post("/chat")
async def fatoora_chat(req: ChatRequest):
    """Chat with Fatoora AI — streaming NDJSON response."""
    log.info(f"[FATOORA] Chat from user={req.user_id}, model={req.model}")

    # Inject company settings into prompt
    settings = _load_settings(req.user_id)
    extra_context = ""
    if settings:
        extra_context = f"""

## Informations de l'entreprise de l'utilisateur (à utiliser comme émetteur par défaut)
- Raison sociale : {settings.get('company_name', 'Non renseigné')}
- Adresse : {settings.get('address', 'Non renseigné')}
- Matricule fiscal : {settings.get('tax_id', 'Non renseigné')}
- Téléphone : {settings.get('phone', 'Non renseigné')}
- Email : {settings.get('email', 'Non renseigné')}
- Banque : {settings.get('bank_name', '')} — RIB : {settings.get('bank_rib', '')}
- Conditions de paiement par défaut : {settings.get('default_payment_terms', 'Paiement à 30 jours')}
- Taux TVA par défaut : {settings.get('default_vat_rate', 19)}%
"""

    llm = create_llm(req.model, temperature=0.3)
    from langchain_core.messages import SystemMessage, HumanMessage

    messages = [
        SystemMessage(content=FATOORA_SYSTEM_PROMPT + extra_context),
        HumanMessage(content=req.message),
    ]

    async def stream():
        yield json.dumps({"type": "stream", "content": ""}) + "\n"
        try:
            full_response = ""
            async for chunk in llm.astream(messages):
                token = chunk.content if hasattr(chunk, "content") else str(chunk)
                if token:
                    full_response += token
                    yield json.dumps({"type": "stream", "content": token}) + "\n"
            yield json.dumps({"type": "done", "full_response": full_response}) + "\n"
        except Exception as e:
            log.error(f"[FATOORA] Stream error: {e}")
            yield json.dumps({"type": "error", "message": str(e)}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# ── Company settings endpoints ───────────────────────────

@router.get("/settings/{user_id}")
async def get_settings(user_id: str):
    """Get company settings for a user."""
    settings = _load_settings(user_id)
    has_logo = _get_logo_path(user_id) is not None
    return {"settings": settings, "has_logo": has_logo}


@router.put("/settings/{user_id}")
async def update_settings(user_id: str, settings: CompanySettings):
    """Update company settings."""
    data = settings.dict()
    _save_settings(user_id, data)
    log.info(f"[FATOORA] Settings updated for user={user_id}")
    return {"ok": True, "settings": data}


@router.post("/settings/{user_id}/logo")
async def upload_logo(user_id: str, file: UploadFile = File(...)):
    """Upload company logo."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "Le fichier doit être une image (PNG, JPG, etc.)")

    # Determine extension
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename else "png"
    if ext not in ("png", "jpg", "jpeg", "webp"):
        ext = "png"

    # Remove old logos
    for old_ext in ("png", "jpg", "jpeg", "svg", "webp"):
        old = FATOORA_LOGOS_DIR / f"{user_id}.{old_ext}"
        if old.exists():
            old.unlink()

    # Save new logo
    logo_path = FATOORA_LOGOS_DIR / f"{user_id}.{ext}"
    content = await file.read()
    logo_path.write_bytes(content)

    log.info(f"[FATOORA] Logo uploaded for user={user_id}: {logo_path}")
    return {"ok": True, "filename": f"{user_id}.{ext}"}


@router.get("/settings/{user_id}/logo")
async def get_logo(user_id: str):
    """Get company logo."""
    logo_path = _get_logo_path(user_id)
    if not logo_path:
        raise HTTPException(404, "Aucun logo trouvé")

    ext = logo_path.rsplit(".", 1)[-1].lower()
    mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}.get(ext, "image/png")
    return Response(content=Path(logo_path).read_bytes(), media_type=mime)


@router.delete("/settings/{user_id}/logo")
async def delete_logo(user_id: str):
    """Delete company logo."""
    for ext in ("png", "jpg", "jpeg", "svg", "webp"):
        p = FATOORA_LOGOS_DIR / f"{user_id}.{ext}"
        if p.exists():
            p.unlink()
    return {"ok": True}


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
    if not data.get("invoice_number"):
        data["invoice_number"] = f"FA-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    if not data.get("date"):
        data["date"] = datetime.utcnow().strftime("%Y-%m-%d")

    issues = validate_invoice(data)
    errors = [i for i in issues if i["severity"] == "error"]
    if errors:
        return {"success": False, "errors": errors, "xml": None}

    xml_content = build_teif_xml(data)
    return {
        "success": True,
        "invoice_number": data["invoice_number"],
        "xml": xml_content,
        "warnings": [i for i in issues if i["severity"] == "warning"],
    }


# ── PDF generation ───────────────────────────────────────

@router.post("/generate-pdf")
async def generate_pdf(invoice: InvoiceData, user_id: str = ""):
    """Generate a professional PDF invoice."""
    data = invoice.dict()
    if not data.get("invoice_number"):
        data["invoice_number"] = f"FA-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    if not data.get("date"):
        data["date"] = datetime.utcnow().strftime("%Y-%m-%d")

    # Merge emitter info from settings if not provided
    if user_id:
        settings = _load_settings(user_id)
        if settings and not data.get("emitter", {}).get("name"):
            data["emitter"] = {
                "name": settings.get("company_name", ""),
                "address": settings.get("address", ""),
                "tax_id": settings.get("tax_id", ""),
                "phone": settings.get("phone", ""),
                "email": settings.get("email", ""),
            }
        if settings and not data.get("payment_terms"):
            data["payment_terms"] = settings.get("default_payment_terms", "Paiement \u00e0 30 jours")

    # Get logo
    logo_path = _get_logo_path(user_id) if user_id else None

    # Generate PDF
    pdf_bytes = generate_invoice_pdf(data, logo_path=logo_path)

    filename = f"facture_{data['invoice_number']}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
