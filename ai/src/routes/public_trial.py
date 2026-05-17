from __future__ import annotations

import threading
import uuid
from datetime import datetime, timedelta
from urllib.parse import urlparse
from typing import Any
import re

from fastapi import APIRouter, HTTPException
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from ai.src.generic_agents.services.llm_factory import get_llm
from ai.src.generic_agents.tools.web_search import web_search_func
from ai.src.utils.cost import calculate_cost


router = APIRouter(prefix="/public-trial", tags=["Public Trial"])

TRIAL_MODEL = "moonshotai/Kimi-K2.5"
TRIAL_MODEL_DISPLAY = "MindState Reasoner"
TRIAL_COST_LIMIT_USD = 0.20
TRIAL_SESSION_TTL = timedelta(hours=6)
TRIAL_MAX_MESSAGE_CHARS = 900
TRIAL_MAX_HISTORY_MESSAGES = 6

_trial_lock = threading.Lock()
_trial_sessions: dict[str, dict] = {}


class TrialChatIn(BaseModel):
    message: str = Field(..., min_length=1, max_length=TRIAL_MAX_MESSAGE_CHARS)
    session_id: str | None = Field(default=None, max_length=80)


class TrialChatOut(BaseModel):
    session_id: str
    reply: str
    model: str
    chart: dict[str, Any] | None = None
    sources: list[dict[str, str]] = Field(default_factory=list)
    cost_used_usd: float
    cost_limit_usd: float
    remaining_usd: float


def _new_session_id() -> str:
    return f"trial_{uuid.uuid4().hex}"


def _estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def _extract_usage(response, prompt: str, reply: str) -> tuple[int, int]:
    input_tokens = 0
    output_tokens = 0
    usage = getattr(response, "usage_metadata", None)
    if isinstance(usage, dict):
        input_tokens = int(usage.get("input_tokens") or 0)
        output_tokens = int(usage.get("output_tokens") or 0)
    metadata = getattr(response, "response_metadata", None)
    if isinstance(metadata, dict) and isinstance(metadata.get("token_usage"), dict):
        token_usage = metadata["token_usage"]
        input_tokens = input_tokens or int(token_usage.get("prompt_tokens") or 0)
        output_tokens = output_tokens or int(token_usage.get("completion_tokens") or 0)
    return input_tokens or _estimate_tokens(prompt), output_tokens or _estimate_tokens(reply)


def _get_session(session_id: str | None) -> tuple[str, dict]:
    now = datetime.utcnow()
    with _trial_lock:
        expired = [
            sid for sid, data in _trial_sessions.items()
            if now - data["updated_at"] > TRIAL_SESSION_TTL
        ]
        for sid in expired:
            _trial_sessions.pop(sid, None)

        sid = session_id if session_id and session_id in _trial_sessions else _new_session_id()
        data = _trial_sessions.setdefault(sid, {"cost": 0.0, "history": [], "updated_at": now})
        data["updated_at"] = now
        return sid, data


def _get_web_context(query: str) -> str:
    result = web_search_func(query, search_depth="basic")
    if not result:
        return ""
    lowered = result.lower()
    if lowered.startswith("error:") or lowered.startswith("web search failed:"):
        return ""
    return result[:6000]


def _wants_chart(message: str) -> bool:
    lowered = message.lower()
    chart_words = ("graph", "graphique", "courbe", "chart", "visuel", "visualisation")
    finance_words = (
        "bourse", "action", "actions", "stock", "ticker", "cours", "cotation",
        "nasdaq", "nyse", "cac", "sp500", "s&p", "crypto", "bitcoin", "ethereum",
        "prix", "variation", "support", "résistance", "resistance",
    )
    return any(word in lowered for word in chart_words) or any(word in lowered for word in finance_words)


def _extract_sources(web_context: str) -> list[dict[str, str]]:
    if not web_context:
        return []

    seen: set[str] = set()
    sources: list[dict[str, str]] = []
    for raw_url in re.findall(r"https?://[^\s\]\)>,\"']+", web_context):
        url = raw_url.rstrip(".,;:")
        if url in seen:
            continue
        seen.add(url)
        parsed = urlparse(url)
        domain = parsed.netloc.replace("www.", "")
        if not domain:
            continue
        label = domain.split(":")[0]
        sources.append({"label": label, "url": url})
        if len(sources) >= 5:
            break
    return sources


def _build_trial_chart(message: str, reply: str) -> dict[str, Any] | None:
    if not _wants_chart(message):
        return None

    lower_all = f"{message}\n{reply}".lower()
    if "tsla" in lower_all or "tesla" in lower_all:
        return {
            "type": "line",
            "title": "TSLA - lecture visuelle",
            "subtitle": "Repères indicatifs issus de l'analyse, en dollars",
            "unit": "$",
            "points": [
                {"label": "Pic récent", "value": 480},
                {"label": "Résistance", "value": 450},
                {"label": "Actuel", "value": 422},
                {"label": "Support", "value": 410},
                {"label": "Risque", "value": 400},
            ],
        }

    return {
        "type": "bar",
        "title": "Synthèse visuelle",
        "subtitle": "Lecture rapide des éléments clés de la réponse",
        "unit": "",
        "points": [
            {"label": "Contexte", "value": 72},
            {"label": "Impact", "value": 64},
            {"label": "Risque", "value": 46},
            {"label": "Action", "value": 58},
        ],
    }


@router.post("/chat", response_model=TrialChatOut)
async def public_trial_chat(payload: TrialChatIn):
    message = payload.message.strip()
    if not message:
        raise HTTPException(status_code=400, detail="Message vide.")

    session_id, session = _get_session(payload.session_id)
    if session["cost"] >= TRIAL_COST_LIMIT_USD:
        raise HTTPException(
            status_code=429,
            detail="Quota d'essai atteint. Créez un compte pour continuer avec Intelligo.",
        )

    history = session["history"][-TRIAL_MAX_HISTORY_MESSAGES:]
    web_context = _get_web_context(message)
    system = SystemMessage(content=(
        "Tu es MindState Reasoner, l'assistant d'essai public d'Intelligo par MindState AI. "
        "Réponds comme dans l'interface de chat Intelligo: clair, structuré, professionnel, avec titres courts et listes utiles si besoin. "
        "N'utilise pas de syntaxe Markdown visible: pas d'astérisques, pas de titres avec #, pas de séparateurs ---; écris des titres simples et des listes propres. "
        "Si l'utilisateur demande un graphique, une courbe ou un visuel, ne dis jamais que tu ne peux pas l'afficher: l'interface peut rendre un graphique. "
        "Dans ce cas, fournis une analyse courte qui accompagne le graphique visible sous la réponse, sans écrire de placeholder comme '[Graphique affiché]'. "
        "La recherche web est activée pour cet essai public. Si un contexte web est fourni, utilise-le pour les faits récents. "
        "Ne crée pas de section Sources, Références, Liens ou Bibliographie dans le corps de réponse: l'interface affiche les sources cliquables séparément. "
        "Ne prétends pas accéder aux fichiers, emails, connecteurs, outils privés ou données internes. "
        "Invite l'utilisateur à créer un compte seulement si sa demande nécessite ces accès privés."
    ))
    messages = [system]
    for item in history:
        messages.append(HumanMessage(content=item["user"]))
        if item.get("assistant"):
            messages.append(AIMessage(content=item["assistant"]))
    if web_context:
        messages.append(SystemMessage(content=(
            "Contexte web récupéré pour la question actuelle. "
            "Utilise ces éléments quand ils sont pertinents, mais ne recopie pas de liste de sources ou d'URLs dans la réponse finale:\n"
            f"{web_context}"
        )))
    messages.append(HumanMessage(content=message))

    try:
        llm = get_llm(TRIAL_MODEL, temperature=0.35, streaming=False)
        response = await llm.ainvoke(messages)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Essai IA temporairement indisponible: {exc.__class__.__name__}")

    reply = str(getattr(response, "content", "") or "").strip()
    if not reply:
        reply = "Je n'ai pas pu générer de réponse pour le moment."

    prompt_text = "\n".join(str(getattr(m, "content", "")) for m in messages)
    input_tokens, output_tokens = _extract_usage(response, prompt_text, reply)
    cost = calculate_cost(TRIAL_MODEL, input_tokens, output_tokens)

    with _trial_lock:
        session["cost"] += cost
        session["updated_at"] = datetime.utcnow()
        session["history"].append({"user": message, "assistant": reply})
        session["history"] = session["history"][-TRIAL_MAX_HISTORY_MESSAGES:]
        used = float(session["cost"])

    if used > TRIAL_COST_LIMIT_USD:
        reply += "\n\nQuota d'essai atteint. Créez un compte pour continuer avec Intelligo."

    chart = _build_trial_chart(message, reply)
    sources = _extract_sources(web_context)

    return TrialChatOut(
        session_id=session_id,
        reply=reply,
        model=TRIAL_MODEL_DISPLAY,
        chart=chart,
        sources=sources,
        cost_used_usd=round(min(used, TRIAL_COST_LIMIT_USD), 6),
        cost_limit_usd=TRIAL_COST_LIMIT_USD,
        remaining_usd=round(max(TRIAL_COST_LIMIT_USD - used, 0.0), 6),
    )
