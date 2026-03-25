"""
CRM Agent — All LangChain tools (deals, scoring, pipeline, SQL, CRUD).

10 outils disponibles :
    1. get_priority_deals      — Classe tous les deals par urgence (live Odoo)
    2. get_deal_details        — Details complets d'un deal + historique
    3. get_pipeline_summary    — KPIs globaux du pipeline
    4. query_crm_data          — SQL SELECT libre sur Odoo
    5. score_deal_tool         — Score d'urgence d'un deal specifique + sauvegarde DB
    6. bulk_score_all_deals    — Score TOUS les deals et persiste en DB
    7. get_urgent_deals_from_db — Lit les deals urgents depuis crm_deal_scores
    8. create_deal_tool         — Cree un nouveau deal/opportunite dans Odoo
    9. update_deal_tool         — Met a jour un deal existant dans Odoo
   10. delete_deal_tool         — Supprime (desactive) un deal dans Odoo
"""
import json
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..db.odoo_db import (
    fetch_all_opportunities,
    fetch_deal_by_id,
    fetch_deal_messages,
    fetch_pipeline_summary,
    fetch_deal_scoring_context,
    execute_safe_query,
    create_deal_in_odoo,
    fetch_crm_stages,
    update_deal_in_odoo,
    delete_deal_in_odoo,
)
from ..scoring import score_deal_from_context
from ..utils.logger import log

from ai.src.data.db import SessionLocal
from ai.src.agents.crm_agent.db.models import CrmDealScore



class GetPriorityDealsInput(BaseModel):
    limit: int = Field(200, description="Max number of deals to analyze (default: 200)")
    filter_level: Optional[str] = Field(
        None,
        description="Filter by level: 'critical', 'important', 'moderate', 'low'. Leave empty for all."
    )

class GetDealDetailsInput(BaseModel):
    deal_id: int = Field(..., description="Deal ID in Odoo (crm_lead.id)")

class GetPipelineSummaryInput(BaseModel):
    pass

class QueryCRMDataInput(BaseModel):
    sql: str = Field(
        ...,
        description=(
            "SQL SELECT query to execute on the Odoo database. "
            "Examples: deals closing this month, pipeline by sales rep, conversion rate. "
            "IMPORTANT: Only SELECT queries are allowed."
        )
    )

class ScoreDealInput(BaseModel):
    deal_id: int = Field(
        ...,
        description="Odoo deal or lead ID (crm_lead.id) to evaluate importance for"
    )
    session_id: str = Field(
        "",
        description="Conversation session ID (to trace who requested the evaluation)"
    )

class BulkScoreInput(BaseModel):
    limit: int = Field(500, description="Max number of deals to score (default: 500)")

class GetUrgentDealsFromDbInput(BaseModel):
    classification: str = Field(
        "important",
        description="Filter by classification: 'critical', 'important', 'moderate', 'low'"
    )
    limit: int = Field(20, description="Max number of deals to return (default: 20)")


def _save_score_to_db(scored: dict, session_id: str = "") -> str:
    """Save the score to crm_deal_scores (UPSERT). Returns the record ID."""
    db = SessionLocal()
    try:
        detail = scored.get("score_detail", {})
        inputs = scored.get("inputs", {})
        odoo_id = int(scored.get("deal_id") or 0)

        actions_list = scored.get("actions", [])
        actions_str = json.dumps(actions_list, ensure_ascii=False) if actions_list else None
        inputs_str = json.dumps(inputs, ensure_ascii=False) if inputs else None

        # UPSERT : chercher un enregistrement existant pour ce deal
        existing = db.query(CrmDealScore).filter(
            CrmDealScore.odoo_deal_id == odoo_id
        ).first()

        if existing:
            existing.deal_name = scored.get("deal_name", "")
            existing.client_name = scored.get("client_name", "")
            existing.commercial = scored.get("commercial", "")
            existing.score_montant = detail.get("S_montant", 0)
            existing.score_probabilite = detail.get("S_probabilite", 0)
            existing.score_urgence = detail.get("S_urgence", 0)
            existing.score_stagnation = detail.get("S_stagnation", 0)
            existing.score_priorite = detail.get("S_priorite", 0)
            existing.score_total = scored.get("score_total", 0)
            existing.p_importance = scored.get("p_importance", 0)
            existing.est_important = scored.get("est_important", False)
            existing.classification = scored.get("classification", "")
            existing.action_recommandee = scored.get("action_recommandee", "")
            existing.actions_json = actions_str
            existing.inputs_json = inputs_str
            existing.expected_revenue = inputs.get("expected_revenue", 0)
            existing.stage_name = f"sequence={inputs.get('stage_sequence')}/{inputs.get('stage_count_total')}"
            existing.jours_inactif = inputs.get("deal_age_days")
            # existing.evaluated_by_session = session_id or None
            db.commit()
            db.refresh(existing)
            log.info(
                "[SCORING] Updated — deal_id=%d, score=%.1f, class=%s",
                existing.odoo_deal_id, existing.score_total, existing.classification,
            )
            return existing.id
        else:
            record = CrmDealScore(
                odoo_deal_id=odoo_id,
                deal_name=scored.get("deal_name", ""),
                client_name=scored.get("client_name", ""),
                commercial=scored.get("commercial", ""),
                score_montant=detail.get("S_montant", 0),
                score_probabilite=detail.get("S_probabilite", 0),
                score_urgence=detail.get("S_urgence", 0),
                score_stagnation=detail.get("S_stagnation", 0),
                score_priorite=detail.get("S_priorite", 0),
                score_total=scored.get("score_total", 0),
                p_importance=scored.get("p_importance", 0),
                est_important=scored.get("est_important", False),
                classification=scored.get("classification", ""),
                action_recommandee=scored.get("action_recommandee", ""),
                actions_json=actions_str,
                inputs_json=inputs_str,
                expected_revenue=inputs.get("expected_revenue", 0),
                probability_odoo=None,
                stage_name=f"sequence={inputs.get('stage_sequence')}/{inputs.get('stage_count_total')}",
                jours_restants=None,
                jours_inactif=inputs.get("deal_age_days"),
                # evaluated_by_session=session_id or None,
            )
            db.add(record)
            db.commit()
            db.refresh(record)
            log.info(
                "[SCORING] Saved — deal_id=%d, score=%.1f, class=%s",
                record.odoo_deal_id, record.score_total, record.classification,
            )
            return record.id
    except Exception as e:
        db.rollback()
        log.error("[SCORING] Failed to save: %s", e)
        return ""
    finally:
        db.close()


def _compact(deal_list, max_items=10):
    """Version compacte d'une liste de deals scores."""
    return [
        {
            "deal_id": d.get("deal_id") or d.get("id"),
            "deal_name": d.get("deal_name"),
            "client_name": d.get("client_name"),
            "score_total": d.get("score_total"),
            "classification": d.get("classification"),
            "expected_revenue": d.get("inputs", {}).get("expected_revenue"),
            "action_recommandee": d.get("action_recommandee"),
        }
        for d in deal_list[:max_items]
    ]



def _get_priority_deals(limit: int = 200, filter_level: Optional[str] = None) -> str:
    """Recupere et classe tous les deals CRM Odoo actifs par urgence."""
    deals = fetch_all_opportunities(limit=limit)

    classified = {"critique": [], "important": [], "modere": [], "faible": []}
    for deal in deals:
        deal_id = deal.get("id")
        ctx = fetch_deal_scoring_context(deal_id)
        if not ctx:
            continue
        ctx["id"] = deal_id
        scored = score_deal_from_context(ctx)
        cl = scored.get("classification", "FAIBLE").lower()
        if cl in classified:
            classified[cl].append(scored)

    result = {
        "total_analysed": len(deals),
        "critique_count": len(classified["critique"]),
        "important_count": len(classified["important"]),
        "modere_count": len(classified["modere"]),
        "faible_count": len(classified["faible"]),
        "top_critique": _compact(classified["critique"], 10),
        "top_important": _compact(classified["important"], 5),
    }

    if filter_level and filter_level in classified:
        result["filtered"] = _compact(classified[filter_level], 20)

    return json.dumps(result, default=str, ensure_ascii=False)


def _get_deal_details(deal_id: int) -> str:
    """Details complets d'un deal + scoring + historique."""
    deal = fetch_deal_by_id(deal_id)
    if not deal:
        return json.dumps({"error": f"Deal ID {deal_id} not found in Odoo."})

    ctx = fetch_deal_scoring_context(deal_id)
    scored = score_deal_from_context(ctx) if ctx else {}
    messages = fetch_deal_messages(deal_id, limit=10)

    return json.dumps(
        {"deal": {**deal, **scored}, "message_history": messages},
        default=str, ensure_ascii=False,
    )




def _get_pipeline_summary() -> str:
    """KPIs globaux du pipeline CRM."""
    summary = fetch_pipeline_summary()
    return json.dumps(summary, default=str, ensure_ascii=False)



def _query_crm_data(sql: str) -> str:
    """Execute une requete SQL SELECT sur Odoo."""
    try:
        rows = execute_safe_query(sql)
        return json.dumps(
            {"rows": rows[:50], "total_rows": len(rows)},
            default=str, ensure_ascii=False,
        )
    except ValueError as e:
        return json.dumps({"error": str(e)})
    except Exception as e:
        return json.dumps({"error": f"SQL error: {str(e)}"})


def _score_deal(deal_id: int, session_id: str = "") -> str:
    """Score un deal via les 5 fonctions independantes. Sauvegarde en DB."""
    ctx = fetch_deal_scoring_context(deal_id)
    if not ctx:
        return json.dumps({"error": f"Deal ID {deal_id} not found in Odoo."})

    ctx["id"] = deal_id
    scored = score_deal_from_context(ctx)
    record_id = _save_score_to_db(scored, session_id)

    result = {
        "equation": (
            "Score = S_amount(30) + S_probability(25) + S_urgency(20) "
            "+ S_stagnation(15) + S_priority(10)"
        ),
        "score_total": scored["score_total"],
        "p_importance": scored["p_importance"],
        "est_important": scored["est_important"],
        "classification": scored["classification"],
        "action_recommandee": scored["action_recommandee"],
        "score_detail": scored["score_detail"],
        "inputs_utilises": scored["inputs"],
        "deal_id": deal_id,
        "deal_name": scored["deal_name"],
        "client_name": scored["client_name"],
        "commercial": scored["commercial"],
        "saved_to_db": bool(record_id),
        "record_id": record_id,
    }
    return json.dumps(result, default=str, ensure_ascii=False)



def _bulk_score_all_deals(limit: int = 500) -> str:
    """Score TOUS les deals Odoo et sauvegarde dans crm_deal_scores."""
    deals = fetch_all_opportunities(limit=limit)
    if not deals:
        return json.dumps({"error": "No deals found in Odoo."})

    counts = {"critique": 0, "important": 0, "modere": 0, "faible": 0, "errors": 0}

    for deal in deals:
        deal_id = deal.get("id")
        try:
            ctx = fetch_deal_scoring_context(deal_id)
            if not ctx:
                counts["errors"] += 1
                continue
            ctx["id"] = deal_id
            scored = score_deal_from_context(ctx)
            _save_score_to_db(scored, session_id="batch")
            cl = scored.get("classification", "FAIBLE").lower()
            if cl in counts:
                counts[cl] += 1
        except Exception as e:
            log.error("[BULK_SCORE] deal_id=%s error=%s", deal_id, e)
            counts["errors"] += 1

    result = {
        "status": "ok",
        "total_scored": len(deals),
        **counts,
        "message": (
            f"{counts['critique']} critique, {counts['important']} important, "
            f"{counts['modere']} modere, {counts['faible']} faible — "
            f"scores saved to crm_deal_scores."
        ),
    }
    return json.dumps(result, ensure_ascii=False)



def _get_urgent_deals_from_db(classification: str = "important", limit: int = 20) -> str:
    """Lit les deals classes par importance depuis crm_deal_scores (pre-calcules)."""
    from sqlalchemy import or_

    db = SessionLocal()
    try:
        cl = classification.lower()
        if cl == "important":
            query = db.query(CrmDealScore).filter(
                or_(
                    CrmDealScore.classification == "CRITIQUE",
                    CrmDealScore.classification == "IMPORTANT",
                )
            )
        else:
            query = db.query(CrmDealScore).filter(
                CrmDealScore.classification == cl.upper()
            )

        records = (
            query.order_by(CrmDealScore.score_total.desc())
            .limit(limit)
            .all()
        )

        if not records:
            return json.dumps({
                "status": "empty",
                "message": (
                    "No deals found in crm_deal_scores. "
                    "Use bulk_score_all_deals to compute scores first."
                ),
                "deals": [],
            }, ensure_ascii=False)

        deals = [
            {
                "deal_id": r.odoo_deal_id,
                "deal_name": r.deal_name,
                "client_name": r.client_name,
                "commercial": r.commercial,
                "score_total": r.score_total,
                "classification": r.classification,
                "action_recommandee": r.action_recommandee,
                "expected_revenue": r.expected_revenue,
                "scored_at": str(r.created_at) if hasattr(r, "created_at") else "",
            }
            for r in records
        ]

        return json.dumps({
            "status": "ok",
            "total": len(deals),
            "classification_filtre": classification,
            "deals": deals,
        }, default=str, ensure_ascii=False)

    except Exception as e:
        log.error("[GET_URGENT] error=%s", e)
        return json.dumps({"error": str(e)})
    finally:
        db.close()



get_priority_deals = StructuredTool.from_function(
    name="get_priority_deals",
    description=(
        "Retrieve and rank all active Odoo CRM deals by urgency level "
        "(CRITIQUE, IMPORTANT, MODERE, FAIBLE) with a score from 0 to 100. "
        "Use for an overview or when the user asks for priority deals."
    ),
    func=_get_priority_deals,
    args_schema=GetPriorityDealsInput,
)

get_deal_details = StructuredTool.from_function(
    name="get_deal_details",
    description=(
        "Retrieve full details of an Odoo deal: client, sales rep, pipeline stage, "
        "priority score, and message/email history. "
        "Use when the user asks for info about a specific deal by its ID."
    ),
    func=_get_deal_details,
    args_schema=GetDealDetailsInput,
)

get_pipeline_summary = StructuredTool.from_function(
    name="get_pipeline_summary",
    description=(
        "Returns a global CRM pipeline summary: number of active deals, total amount, "
        "weighted amount by probability, overdue deals, stagnant deals. "
        "Use for global pipeline questions or KPIs."
    ),
    func=_get_pipeline_summary,
    args_schema=GetPipelineSummaryInput,
)

query_crm_data = StructuredTool.from_function(
    name="query_crm_data",
    description=(
        "Execute a SQL SELECT query on the Odoo database to answer specific "
        "questions about deals, clients, sales reps, or CRM statistics. "
        "IMPORTANT: Only SELECT queries are allowed (read-only). "
        "Examples: deals closing this month, conversion rate, deals by sales rep."
    ),
    func=_query_crm_data,
    args_schema=QueryCRMDataInput,
)

score_deal_tool = StructuredTool.from_function(
    name="score_deal",
    description=(
        "Evaluate the importance of an Odoo CRM deal using an independent scoring equation. "
        "Equation: Score = S_amount(30%) + S_probability(25%) + S_urgency(20%) "
        "+ S_stagnation(15%) + S_priority(10%). "
        "Returns classification (CRITIQUE/IMPORTANT/MODERE/FAIBLE), saves to database. "
        "Use when the user asks if a deal is important or what its score is."
    ),
    func=_score_deal,
    args_schema=ScoreDealInput,
)

bulk_score_all_deals_tool = StructuredTool.from_function(
    name="bulk_score_all_deals",
    description=(
        "Score ALL Odoo CRM deals and save results to crm_deal_scores. "
        "Use when the user asks to compute or refresh scores for all deals. "
        "After execution, use get_urgent_deals_from_db to read the results."
    ),
    func=_bulk_score_all_deals,
    args_schema=BulkScoreInput,
)

get_urgent_deals_from_db_tool = StructuredTool.from_function(
    name="get_urgent_deals_from_db",
    description=(
        "Read urgent deals (CRITIQUE and IMPORTANT) from crm_deal_scores "
        "where scores have been pre-computed. "
        "Use AS PRIORITY for 'What are my urgent deals?' "
        "If the database is empty, suggest running bulk_score_all_deals first."
    ),
    func=_get_urgent_deals_from_db,
    args_schema=GetUrgentDealsFromDbInput,
)



class CreateDealInput(BaseModel):
    """Schema d'entree pour la creation d'un nouveau deal dans Odoo."""
    name: str = Field(
        ...,
        description="Deal / opportunity name (required). Ex: 'ERP Project Company X'"
    )
    deal_type: str = Field(
        "opportunity",
        description="Type: 'opportunity' (default) or 'lead'"
    )
    partner_name: Optional[str] = Field(
        None,
        description="Client / contact name. Ex: 'Ahmed Ben Salah'"
    )
    email_from: Optional[str] = Field(
        None,
        description="Client email. Ex: 'ahmed@company.tn'"
    )
    phone: Optional[str] = Field(
        None,
        description="Client phone number. Ex: '+216 50 123 456'"
    )
    expected_revenue: float = Field(
        0.0,
        description="Expected revenue in TND. Ex: 25000"
    )
    description: Optional[str] = Field(
        None,
        description="Deal notes or description"
    )
    stage_id: Optional[int] = Field(
        None,
        description="Pipeline stage ID (if not provided, defaults to first stage)"
    )
    user_id: Optional[int] = Field(
        None,
        description="Odoo sales rep ID (res.users). If not provided, unassigned."
    )


def _create_deal(
    name: str,
    deal_type: str = "opportunity",
    partner_name: Optional[str] = None,
    email_from: Optional[str] = None,
    phone: Optional[str] = None,
    expected_revenue: float = 0.0,
    description: Optional[str] = None,
    stage_id: Optional[int] = None,
    user_id: Optional[int] = None,
) -> str:
    """Cree un nouveau deal dans Odoo et retourne le resultat en JSON."""
    try:
        result = create_deal_in_odoo(
            name=name,
            deal_type=deal_type,
            partner_name=partner_name,
            email_from=email_from,
            phone=phone,
            expected_revenue=expected_revenue,
            description=description,
            stage_id=stage_id,
            user_id=user_id,
        )

        if not result:
            return json.dumps({"error": "Failed to create the deal in Odoo."})

        # Recuperer le nom de l'etape pour enrichir la reponse
        stage_name = ""
        if result.get("stage_id"):
            stages = fetch_crm_stages()
            for s in stages:
                if s["id"] == result["stage_id"]:
                    stage_name = s["name"]
                    break

        log.info(
            "[CREATE_DEAL] Deal cree avec succes: id=%s, name=%s, type=%s",
            result.get("id"), name, deal_type,
        )

        return json.dumps({
            "status": "ok",
            "message": f"Deal '{name}' cree avec succes dans Odoo.",
            "deal": {
                "id": result.get("id"),
                "name": result.get("name"),
                "type": result.get("type"),
                "partner_name": result.get("partner_name"),
                "email_from": result.get("email_from"),
                "phone": result.get("phone"),
                "expected_revenue": result.get("expected_revenue"),
                "stage_id": result.get("stage_id"),
                "stage_name": stage_name,
                "create_date": str(result.get("create_date", "")),
            },
        }, default=str, ensure_ascii=False)

    except Exception as e:
        log.error("[CREATE_DEAL] Erreur creation deal: %s", e)
        return json.dumps({"error": f"Erreur lors de la creation du deal: {str(e)}"})


create_deal_tool = StructuredTool.from_function(
    name="create_deal",
    description=(
        "Create a new deal (opportunity or lead) in the Odoo CRM. "
        "Use when the user asks to add a new deal, opportunity, or lead. "
        "Required: deal name. Optional: client name, email, phone, amount, description, stage, sales rep. "
        "Returns the new deal ID and details."
    ),
    func=_create_deal,
    args_schema=CreateDealInput,
)


class UpdateDealInput(BaseModel):
    """Schema d'entree pour la mise a jour d'un deal dans Odoo."""
    deal_id: int = Field(
        ...,
        description="Odoo deal ID to update (crm_lead.id)"
    )
    name: Optional[str] = Field(
        None,
        description="New deal name"
    )
    partner_name: Optional[str] = Field(
        None,
        description="New client name"
    )
    email_from: Optional[str] = Field(
        None,
        description="New client email"
    )
    phone: Optional[str] = Field(
        None,
        description="New client phone number"
    )
    expected_revenue: Optional[float] = Field(
        None,
        description="New expected revenue in TND"
    )
    description: Optional[str] = Field(
        None,
        description="New description / notes"
    )
    stage_id: Optional[int] = Field(
        None,
        description="New pipeline stage ID"
    )
    user_id: Optional[int] = Field(
        None,
        description="New sales rep ID (res.users)"
    )
    probability: Optional[float] = Field(
        None,
        description="New probability (0-100)"
    )
    date_deadline: Optional[str] = Field(
        None,
        description="New deadline (format YYYY-MM-DD)"
    )


def _update_deal(
    deal_id: int,
    name: Optional[str] = None,
    partner_name: Optional[str] = None,
    email_from: Optional[str] = None,
    phone: Optional[str] = None,
    expected_revenue: Optional[float] = None,
    description: Optional[str] = None,
    stage_id: Optional[int] = None,
    user_id: Optional[int] = None,
    probability: Optional[float] = None,
    date_deadline: Optional[str] = None,
) -> str:
    """Met a jour un deal existant dans Odoo."""
    try:
        fields = {
            k: v for k, v in {
                "name": name,
                "partner_name": partner_name,
                "email_from": email_from,
                "phone": phone,
                "expected_revenue": expected_revenue,
                "description": description,
                "stage_id": stage_id,
                "user_id": user_id,
                "probability": probability,
                "date_deadline": date_deadline,
            }.items() if v is not None
        }

        if not fields:
            return json.dumps({"error": "Aucun champ a mettre a jour."})

        result = update_deal_in_odoo(deal_id, **fields)

        if result.get("error"):
            return json.dumps(result)

        if not result.get("id"):
            return json.dumps({"error": f"Deal ID {deal_id} non trouve dans Odoo."})

        log.info(
            "[UPDATE_DEAL] Deal mis a jour: id=%s, champs=%s",
            deal_id, list(fields.keys()),
        )

        return json.dumps({
            "status": "ok",
            "message": f"Deal ID {deal_id} mis a jour avec succes.",
            "updated_fields": list(fields.keys()),
            "deal": {
                "id": result.get("id"),
                "name": result.get("name"),
                "type": result.get("type"),
                "partner_name": result.get("partner_name"),
                "email_from": result.get("email_from"),
                "phone": result.get("phone"),
                "expected_revenue": result.get("expected_revenue"),
                "stage_id": result.get("stage_id"),
            },
        }, default=str, ensure_ascii=False)

    except Exception as e:
        log.error("[UPDATE_DEAL] Erreur: %s", e)
        return json.dumps({"error": f"Erreur lors de la mise a jour: {str(e)}"})


update_deal_tool = StructuredTool.from_function(
    name="update_deal",
    description=(
        "Update an existing deal in Odoo CRM. "
        "Use when the user wants to modify a deal's name, client, amount, stage, sales rep, etc. "
        "Required: deal_id. Then provide only the fields to change. "
        "Returns the updated deal details."
    ),
    func=_update_deal,
    args_schema=UpdateDealInput,
)


class DeleteDealInput(BaseModel):
    """Schema d'entree pour la suppression d'un deal dans Odoo."""
    deal_id: int = Field(
        ...,
        description="Odoo deal ID to delete (crm_lead.id)"
    )
    hard_delete: bool = Field(
        False,
        description="True = permanent deletion, False = deactivation (default: False)"
    )


def _delete_deal(deal_id: int, hard_delete: bool = False) -> str:
    """Delete or deactivate a deal in Odoo."""
    try:
        result = delete_deal_in_odoo(deal_id, hard_delete=hard_delete)

        if result.get("error"):
            return json.dumps(result)

        log.info(
            "[DELETE_DEAL] Deal %s: id=%s, name=%s",
            result.get("mode"), deal_id, result.get("deal_name"),
        )

        return json.dumps({
            "status": "ok",
            "message": f"Deal '{result.get('deal_name')}' (ID {deal_id}) {result.get('mode')} avec succes.",
            "deal_id": deal_id,
            "deal_name": result.get("deal_name"),
            "mode": result.get("mode"),
        }, ensure_ascii=False)

    except Exception as e:
        log.error("[DELETE_DEAL] Erreur: %s", e)
        return json.dumps({"error": f"Erreur lors de la suppression: {str(e)}"})


delete_deal_tool = StructuredTool.from_function(
    name="delete_deal",
    description=(
        "Delete (deactivate) a deal in Odoo CRM. "
        "By default, the deal is soft-deleted (deactivated, active=FALSE). "
        "Use when the user asks to remove or delete a deal. "
        "Required: deal_id. Optional: hard_delete (True for permanent deletion)."
    ),
    func=_delete_deal,
    args_schema=DeleteDealInput,
)
