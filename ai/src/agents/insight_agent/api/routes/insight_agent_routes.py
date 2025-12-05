import logging
from uuid import uuid4
from fastapi import APIRouter, HTTPException

from ai.src.agents.insight_agent.agent import DataCollectionAgent
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InsightAgentRequest,
    InsightAgentResponse,
)
from ai.src.agents.insight_agent.config import OPENAI_API_KEY, MODEL, DEFAULT_RESULTS

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/insight-agent",
    tags=["Insight Agent"],
)

# Sessions en mémoire : session_id -> DataCollectionAgent
SESSIONS: dict[str, DataCollectionAgent] = {}


def create_insight_agent() -> DataCollectionAgent:
    if not OPENAI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Missing OPENAI_API_KEY_MARKET_ANALYSIS_AGENT in environment.",
        )

    logger.info("🧠 Création d'une nouvelle instance DataCollectionAgent")
    agent = DataCollectionAgent(
        api_key=OPENAI_API_KEY,
        model_name=MODEL,
        num_results=DEFAULT_RESULTS,
    )
    return agent


@router.post("/initialize")
def initialize_session() -> dict:
    """
    Initialise une nouvelle session Insight Agent.
    Retourne : {"session_id": "uuid-..."}.
    """
    session_id = str(uuid4())
    logger.info("🔐 /initialize appelé → nouvelle session_id=%s", session_id)

    agent = create_insight_agent()
    SESSIONS[session_id] = agent

    return {"session_id": session_id}


@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(
    session_id: str,
    payload: InsightAgentRequest,
) -> InsightAgentResponse:
    """
    Parle à l'agent pour une session donnée.
    Body : {"user_input": "..."}
    """
    logger.info("💬 /talk appelé pour session_id=%s, user_input=%r", session_id, payload.user_input)

    if session_id not in SESSIONS:
        logger.warning("❌ /talk session_id inconnu: %s", session_id)
        raise HTTPException(status_code=404, detail="Invalid session_id")

    agent = SESSIONS[session_id]

    try:
        answer = agent.run(payload.user_input)
        logger.info("✅ Réponse générée pour session_id=%s (longueur=%d)", session_id, len(answer))

        return InsightAgentResponse(answer=answer)

    except Exception as e:
        logger.exception("🔥 Erreur lors de l'exécution de l'agent: %s", e)
        raise HTTPException(status_code=500, detail=f"Agent error: {e}")

@router.get("/debug/links/{session_id}", include_in_schema=False)
def debug_get_links(session_id: str):
    """
    Endpoint de DEBUG (non documenté dans Swagger) pour voir
    les liens du dernier web search de cette session.
    """
    from fastapi import HTTPException

    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    agent = SESSIONS[session_id]

    # On lit directement le cache de l'agent
    last_results = agent.web.last_results
    links = [r.get("url") for r in last_results if r.get("url")]

    return {
        "session_id": session_id,
        "nb_links": len(links),
        "links": links,
    }
