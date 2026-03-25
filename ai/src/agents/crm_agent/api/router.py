
import uuid
import json as _json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse, HTMLResponse

from .schemas import CRMChatRequest, CRMChatResponse, CRMWhatsAppReportResponse
from ..services.chat_service import run_crm_agent_with_history, stream_crm_agent_response
from ..services.whatsapp_service import send_whatsapp_message, send_deals_reminder
from ..utils.logger import log

import os


router = APIRouter(prefix="/crm", tags=["CRM Agent"])

WHATSAPP_TO = os.getenv("WHATSAPP_NOTIFY_NUMBER", "+21650367824")


# ─── Dashboard HTML ──────────────────────────────────────────────────────────

@router.get("/dashboard", response_class=HTMLResponse)
def serve_dashboard():
    """Sert le dashboard CRM Agent."""
    html_path = Path(__file__).parent.parent / "static" / "dashboard.html"
    if not html_path.exists():
        raise HTTPException(status_code=404, detail="Dashboard HTML not found")
    return HTMLResponse(content=html_path.read_text(encoding="utf-8"))


# ─── API endpoints pour le dashboard ─────────────────────────────────────────

@router.get("/deals/urgent")
def get_urgent_deals():
    """
    Retourne tous les deals scores depuis crm_deal_scores, triés par score décroissant.
    """
    from ai.src.data.db import SessionLocal
    from ai.src.agents.crm_agent.db.models import CrmDealScore

    db = SessionLocal()
    try:
        records = (
            db.query(CrmDealScore)
            .order_by(CrmDealScore.score_total.desc())
            .all()
        )

        deals = []
        for r in records:
            actions = []
            if r.actions_json:
                try:
                    actions = _json.loads(r.actions_json)
                except Exception:
                    pass

            inputs = {}
            if r.inputs_json:
                try:
                    inputs = _json.loads(r.inputs_json)
                except Exception:
                    pass

            deals.append({
                "id": r.odoo_deal_id,
                "deal_name": r.deal_name,
                "client_name": r.client_name,
                "commercial": r.commercial,
                "score_total": r.score_total,
                "score_detail": {
                    "S_montant": r.score_montant,
                    "S_probabilite": r.score_probabilite,
                    "S_urgence": r.score_urgence,
                    "S_stagnation": r.score_stagnation,
                    "S_priorite": r.score_priorite,
                },
                "inputs": inputs,
                "p_importance": r.p_importance,
                "est_important": r.est_important,
                "classification": r.classification,
                "action_recommandee": r.action_recommandee,
                "actions": actions,
                "expected_revenue": r.expected_revenue,
                "stage_name": r.stage_name,
                "jours_inactif": r.jours_inactif,
                "evaluated_at": r.evaluated_at.isoformat() if r.evaluated_at else None,
            })

        return {"deals": deals, "count": len(deals)}
    except Exception as e:
        log.error("[CRM_API] get_urgent_deals error: %s", e)
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        db.close()


@router.get("/deals/{deal_id}")
def get_deal_detail(deal_id: int):
    """
    Retourne les détails complets d'un deal depuis crm_deal_scores + contexte Odoo.
    """
    from ai.src.data.db import SessionLocal
    from ai.src.agents.crm_agent.db.models import CrmDealScore
    from ..db.odoo_db import fetch_deal_scoring_context

    db = SessionLocal()
    try:
        record = (
            db.query(CrmDealScore)
            .filter(CrmDealScore.odoo_deal_id == deal_id)
            .first()
        )

        if not record:
            raise HTTPException(status_code=404, detail=f"Aucun score trouvé pour deal_id={deal_id}")

        actions = []
        if record.actions_json:
            try:
                actions = _json.loads(record.actions_json)
            except Exception:
                pass

        inputs = {}
        if record.inputs_json:
            try:
                inputs = _json.loads(record.inputs_json)
            except Exception:
                pass

        # Enrichir avec le contexte Odoo
        odoo_context = {}
        try:
            odoo_context = fetch_deal_scoring_context(deal_id) or {}
        except Exception:
            pass

        return {
            "id": record.odoo_deal_id,
            "deal_name": record.deal_name,
            "client_name": record.client_name,
            "commercial": record.commercial,
            "score_total": record.score_total,
            "score_detail": {
                "S_montant": record.score_montant,
                "S_probabilite": record.score_probabilite,
                "S_urgence": record.score_urgence,
                "S_stagnation": record.score_stagnation,
                "S_priorite": record.score_priorite,
            },
            "inputs": inputs,
            "p_importance": record.p_importance,
            "est_important": record.est_important,
            "classification": record.classification,
            "action_recommandee": record.action_recommandee,
            "actions": actions,
            "expected_revenue": record.expected_revenue,
            "stage_name": record.stage_name,
            "jours_inactif": record.jours_inactif,
            "evaluated_at": record.evaluated_at.isoformat() if record.evaluated_at else None,
            "odoo_context": {
                "client_email": odoo_context.get("has_email"),
                "client_phone": odoo_context.get("has_phone"),
                "has_description": odoo_context.get("has_description"),
                "nb_messages": odoo_context.get("nb_messages"),
                "nb_activities": odoo_context.get("nb_activities"),
                "deal_age_days": odoo_context.get("deal_age_days"),
                "create_date": str(odoo_context.get("create_date", "")),
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        log.error("[CRM_API] get_deal_detail error: %s", e)
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        db.close()


# ─── Session & Chat ──────────────────────────────────────────────────────────

@router.post("/initialize")
def initialize_session():
    """Initialiser une nouvelle session CRM."""
    session_id = str(uuid.uuid4())
    log.info("[CRM_API] New session initialized: %s", session_id)
    return {"session_id": session_id}


@router.post("/chat/{session_id}", response_model=CRMChatResponse)
async def crm_chat(session_id: str, request: CRMChatRequest):
    """Envoyer un message au CRM Agent dans une session existante."""
    log.info("[CRM_API] Chat request - session: %s, streaming: %s", session_id, request.streaming)

    try:
        if request.streaming:
            return StreamingResponse(
                stream_crm_agent_response(
                    session_id=session_id,
                    message=request.message,
                    user_id=request.user_id,
                ),
                media_type="text/plain",
                headers={"X-Session-Id": session_id},
            )
        else:
            reply = run_crm_agent_with_history(
                session_id=session_id,
                message=request.message,
                user_id=request.user_id,
            )
            return CRMChatResponse(session_id=session_id, reply=reply)

    except Exception as e:
        log.error("[CRM_API] Chat failed - session: %s, error: %s", session_id, str(e))
        raise HTTPException(status_code=500, detail=f"CRM Agent error: {str(e)}")


# ─── WhatsApp ────────────────────────────────────────────────────────────────

@router.post("/report/whatsapp", response_model=CRMWhatsAppReportResponse)
def trigger_whatsapp_report():
    """Déclencher manuellement le rapport WhatsApp des deals urgents."""
    log.info("[CRM_API] Manual WhatsApp report triggered")
    try:
        from ai.src.data.db import SessionLocal
        from ai.src.agents.crm_agent.db.models import CrmDealScore
        from sqlalchemy import or_

        db = SessionLocal()
        records = (
            db.query(CrmDealScore)
            .filter(or_(
                CrmDealScore.classification == "CRITIQUE",
                CrmDealScore.classification == "IMPORTANT",
            ))
            .order_by(CrmDealScore.score_total.desc())
            .limit(5)
            .all()
        )

        deals = []
        for r in records:
            actions = []
            if r.actions_json:
                try:
                    actions = _json.loads(r.actions_json)
                except Exception:
                    pass

            deals.append({
                "deal_name": r.deal_name,
                "score_total": r.score_total,
                "classification": r.classification,
                "action_recommandee": r.action_recommandee,
                "actions": actions,
                "expected_revenue": r.expected_revenue,
            })
        db.close()

        if not deals:
            return CRMWhatsAppReportResponse(
                status="ok",
                message="Aucun deal CRITIQUE ou IMPORTANT dans la base.",
                deals_count=0,
            )

        result = send_deals_reminder(WHATSAPP_TO, deals)
        return CRMWhatsAppReportResponse(
            status=result.get("status", "error"),
            message=f"{len(deals)} deal(s) urgent(s) — WhatsApp envoyé à {WHATSAPP_TO}: {result.get('status')}",
            deals_count=len(deals),
        )
    except Exception as e:
        log.error("[CRM_API] WhatsApp report failed: %s", str(e))
        raise HTTPException(status_code=500, detail=f"WhatsApp report error: {str(e)}")


@router.post("/whatsapp/test")
def test_whatsapp():
    """Tester l'envoi WhatsApp."""
    log.info("[CRM_API] WhatsApp test triggered → %s", WHATSAPP_TO)
    result = send_whatsapp_message(WHATSAPP_TO, "🤖 Test CRM Agent — WhatsApp fonctionne !")
    return {
        "to": WHATSAPP_TO,
        "status": result.get("status"),
        "detail": result,
    }
