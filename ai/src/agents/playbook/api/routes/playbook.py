"""Playbook AI — API routes for strategic playbook generation."""

import json
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse, Response
from pydantic import BaseModel, Field

from ai.src.agents.playbook.prompt import PLAYBOOK_SYSTEM_PROMPT
from ai.src.agents.playbook.services.pdf_generator import generate_playbook_pdf
from ai.src.generic_agents.services.llm_factory import get_llm
from ai.src.generic_agents.utils.logger import log

router = APIRouter(prefix="/api/playbook", tags=["Playbook AI"])

# ── Storage ────────────────────────────────────────────────────
DATA_DIR = Path("/tmp/playbook_data")
DATA_DIR.mkdir(parents=True, exist_ok=True)


# ── Models ─────────────────────────────────────────────────────
class ChatRequest(BaseModel):
    message: str
    user_id: str
    conversation_id: str | None = None
    model: str = "Qwen/Qwen3-235B-A22B-Thinking-2507"
    history: list[dict] = Field(default_factory=list)


class GeneratePDFRequest(BaseModel):
    title: str
    category: str = "Playbook"
    content: str
    company_name: str | None = None
    author: str | None = None
    user_id: str = ""


class PlaybookSaveRequest(BaseModel):
    user_id: str
    title: str
    category: str
    content: str
    flow_data: dict | None = None


class TemplateRequest(BaseModel):
    template_id: str
    user_id: str
    company_name: str | None = None
    sector: str | None = None
    model: str = "Qwen/Qwen3-235B-A22B-Thinking-2507"


# ── Templates library ─────────────────────────────────────────
TEMPLATES = [
    {
        "id": "sales-prospection",
        "title": "Playbook Prospection B2B",
        "category": "Sales",
        "icon": "target",
        "color": "#7C3AED",
        "description": "Guide complet de prospection : ICP, canaux, scripts, séquences, KPIs",
        "prompt": "Génère un playbook de prospection B2B complet et détaillé. Inclus : définition de l'ICP (Ideal Customer Profile), stratégie multicanal (LinkedIn, email, téléphone), scripts d'approche, séquences de follow-up, templates d'emails, qualification BANT, gestion des objections, KPIs et métriques de performance, timeline de mise en place sur 90 jours.",
    },
    {
        "id": "marketing-launch",
        "title": "Go-to-Market Launch",
        "category": "Marketing",
        "icon": "rocket",
        "color": "#EC4899",
        "description": "Plan de lancement produit complet : positionnement, canaux, timeline, budget",
        "prompt": "Génère un playbook Go-to-Market complet pour le lancement d'un produit/service. Inclus : analyse de marché, positionnement, messaging et value proposition, stratégie de contenu, plan de lancement pré/post, canaux d'acquisition, partenariats, PR, budget estimatif, KPIs par phase, timeline sur 6 mois.",
    },
    {
        "id": "hr-onboarding",
        "title": "Onboarding Employé 30-60-90",
        "category": "RH",
        "icon": "users",
        "color": "#10B981",
        "description": "Programme d'intégration structuré sur 90 jours avec checklists",
        "prompt": "Génère un playbook d'onboarding employé avec le framework 30-60-90 jours. Inclus : pré-boarding (avant J1), semaine 1 jour par jour, objectifs à 30 jours, objectifs à 60 jours, objectifs à 90 jours, checklists par étape, liste des meetings à planifier, outils à configurer, formation initiale, mentor/buddy system, évaluation de période d'essai, KPIs d'intégration.",
    },
    {
        "id": "ops-sop",
        "title": "Standard Operating Procedures",
        "category": "Opérations",
        "icon": "clipboard",
        "color": "#F59E0B",
        "description": "Template SOP avec processus, responsables, checklists qualité",
        "prompt": "Génère un playbook de Standard Operating Procedures (SOP) pour une entreprise. Inclus : méthodologie de documentation des processus, template SOP standard, classification des processus (critique, important, standard), matrice RACI, checklists qualité, processus de revue et mise à jour, gestion des exceptions, formation des équipes, audit interne, KPIs opérationnels.",
    },
    {
        "id": "startup-fundraise",
        "title": "Guide Levée de Fonds",
        "category": "Startup",
        "icon": "trending-up",
        "color": "#6366F1",
        "description": "Stratégie complète de fundraising : préparation, pitch, term sheet, closing",
        "prompt": "Génère un playbook de levée de fonds pour une startup. Inclus : préparation (metrics, data room, pitch deck), identification et ciblage des investisseurs, stratégie d'approche (warm intros, cold outreach), préparation au pitch (storytelling, Q&A), processus de due diligence, négociation de term sheet, points de vigilance juridiques, timeline type d'une levée (3-6 mois), erreurs à éviter, templates d'emails aux investisseurs.",
    },
    {
        "id": "sales-objections",
        "title": "Gestion des Objections",
        "category": "Sales",
        "icon": "shield",
        "color": "#EF4444",
        "description": "Scripts et techniques pour gérer toutes les objections commerciales",
        "prompt": "Génère un playbook de gestion des objections commerciales. Inclus : les 20 objections les plus fréquentes classées par catégorie (prix, timing, concurrence, besoin, autorité), technique LAER (Listen, Acknowledge, Explore, Respond) pour chaque objection, scripts mot-à-mot, stratégies de reframe, cas pratiques avec dialogues, métriques de conversion par objection, formation des commerciaux.",
    },
    {
        "id": "marketing-content",
        "title": "Stratégie Content Marketing",
        "category": "Marketing",
        "icon": "edit-3",
        "color": "#8B5CF6",
        "description": "Plan éditorial, création de contenu, distribution, mesure de performance",
        "prompt": "Génère un playbook de Content Marketing complet. Inclus : audit de contenu existant, définition des personas et du buyer journey, stratégie éditoriale (piliers, formats, ton), calendrier éditorial type, workflow de production (brief, rédaction, review, publication), stratégie SEO (keywords, topic clusters), distribution (organic, paid, social, email), repurposing, mesure de performance (KPIs par format et par canal), outils recommandés, budget type.",
    },
    {
        "id": "hr-recruitment",
        "title": "Processus de Recrutement",
        "category": "RH",
        "icon": "search",
        "color": "#14B8A6",
        "description": "Pipeline de recrutement end-to-end : sourcing, entretiens, offre, intégration",
        "prompt": "Génère un playbook de recrutement end-to-end. Inclus : définition du besoin et fiche de poste, stratégie de sourcing (jobboards, LinkedIn, cooptation, chasse), tri des CV et scoring, entretien téléphonique (grille), entretien technique (évaluation), entretien culture fit, cas pratique/test, prise de références, processus de décision, offre et négociation, pré-boarding, KPIs de recrutement (time-to-hire, cost-per-hire, quality-of-hire), outils ATS recommandés.",
    },
]


# ── Chat endpoint ──────────────────────────────────────────────
@router.post("/chat")
async def playbook_chat(req: ChatRequest):
    """Chat with Playbook AI — streaming NDJSON response."""
    log.info(f"[PLAYBOOK] Chat from user={req.user_id}, model={req.model}")

    llm = get_llm(req.model, temperature=0.4)

    from langchain_core.messages import SystemMessage, HumanMessage, AIMessage

    messages = [SystemMessage(content=PLAYBOOK_SYSTEM_PROMPT)]

    # Add conversation history
    for msg in req.history[-20:]:
        if msg.get("role") == "user":
            messages.append(HumanMessage(content=msg["content"]))
        elif msg.get("role") == "assistant":
            messages.append(AIMessage(content=msg["content"]))

    messages.append(HumanMessage(content=req.message))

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
            log.error(f"[PLAYBOOK] Stream error: {e}")
            yield json.dumps({"type": "error", "message": str(e)}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# ── Generate from template ─────────────────────────────────────
@router.post("/generate-from-template")
async def generate_from_template(req: TemplateRequest):
    """Generate a playbook from a predefined template — streaming."""
    template = next((t for t in TEMPLATES if t["id"] == req.template_id), None)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")

    log.info(f"[PLAYBOOK] Generate from template={req.template_id}, user={req.user_id}")

    llm = get_llm(req.model, temperature=0.4)
    from langchain_core.messages import SystemMessage, HumanMessage

    # Build contextual prompt
    prompt = template["prompt"]
    if req.company_name:
        prompt += f"\n\nContexte : l'entreprise s'appelle '{req.company_name}'."
    if req.sector:
        prompt += f" Elle opère dans le secteur : {req.sector}."
    prompt += "\n\nGénère le playbook complet maintenant, bien structuré avec des titres ##, ###, des tableaux, des checklists, des KPIs et une timeline."

    messages = [
        SystemMessage(content=PLAYBOOK_SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ]

    async def stream():
        yield json.dumps({"type": "template", "title": template["title"], "category": template["category"]}) + "\n"
        try:
            full_response = ""
            async for chunk in llm.astream(messages):
                token = chunk.content if hasattr(chunk, "content") else str(chunk)
                if token:
                    full_response += token
                    yield json.dumps({"type": "stream", "content": token}) + "\n"
            yield json.dumps({"type": "done", "full_response": full_response}) + "\n"
        except Exception as e:
            log.error(f"[PLAYBOOK] Template stream error: {e}")
            yield json.dumps({"type": "error", "message": str(e)}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# ── Templates list ─────────────────────────────────────────────
@router.get("/templates")
async def list_templates():
    """Return the list of available playbook templates."""
    return {"templates": TEMPLATES}


# ── PDF Export ─────────────────────────────────────────────────
@router.post("/export-pdf")
async def export_pdf(req: GeneratePDFRequest):
    """Generate and return a professional playbook PDF."""
    log.info(f"[PLAYBOOK] PDF export: title={req.title}")

    try:
        pdf_bytes = generate_playbook_pdf(
            title=req.title,
            category=req.category,
            content=req.content,
            company_name=req.company_name,
            author=req.author,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="playbook_{req.title[:30].replace(" ", "_")}.pdf"'
            },
        )
    except Exception as e:
        log.error(f"[PLAYBOOK] PDF generation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ── Save / Load playbooks ─────────────────────────────────────
@router.post("/save")
async def save_playbook(req: PlaybookSaveRequest):
    """Save a playbook for a user."""
    user_dir = DATA_DIR / req.user_id
    user_dir.mkdir(parents=True, exist_ok=True)

    playbook_id = str(uuid.uuid4())[:8]
    playbook = {
        "id": playbook_id,
        "title": req.title,
        "category": req.category,
        "content": req.content,
        "flow_data": req.flow_data,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat(),
    }

    (user_dir / f"{playbook_id}.json").write_text(
        json.dumps(playbook, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    log.info(f"[PLAYBOOK] Saved playbook {playbook_id} for user {req.user_id}")
    return {"id": playbook_id, "message": "Playbook saved"}


@router.get("/list/{user_id}")
async def list_playbooks(user_id: str):
    """List all saved playbooks for a user."""
    user_dir = DATA_DIR / user_id
    if not user_dir.exists():
        return {"playbooks": []}

    playbooks = []
    for f in sorted(user_dir.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            playbooks.append({
                "id": data["id"],
                "title": data["title"],
                "category": data["category"],
                "created_at": data.get("created_at", ""),
            })
        except Exception:
            continue

    return {"playbooks": playbooks}


@router.get("/load/{user_id}/{playbook_id}")
async def load_playbook(user_id: str, playbook_id: str):
    """Load a specific playbook."""
    path = DATA_DIR / user_id / f"{playbook_id}.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Playbook not found")

    data = json.loads(path.read_text(encoding="utf-8"))
    return data


@router.delete("/delete/{user_id}/{playbook_id}")
async def delete_playbook(user_id: str, playbook_id: str):
    """Delete a saved playbook."""
    path = DATA_DIR / user_id / f"{playbook_id}.json"
    if path.exists():
        path.unlink()
        log.info(f"[PLAYBOOK] Deleted playbook {playbook_id} for user {user_id}")
        return {"message": "Playbook deleted"}
    raise HTTPException(status_code=404, detail="Playbook not found")
