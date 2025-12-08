import logging
from uuid import uuid4
from fastapi import APIRouter, HTTPException

from ai.src.agents.insight_agent.agent import DataCollectionAgent
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InsightAgentRequest,
    InsightAgentResponse,
)
from ai.src.agents.insight_agent.config import OPENAI_API_KEY, MODEL

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/insight-agent",
    tags=["Insight Agent"],
)

# Session memory
SESSIONS: dict[str, DataCollectionAgent] = {}


def create_insight_agent() -> DataCollectionAgent:
    if not OPENAI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Missing OPENAI_API_KEY_MARKET_ANALYSIS_AGENT in environment.",
        )

    logger.info("🧠 New DataCollectionAgent instance created")
    return DataCollectionAgent(
        api_key=OPENAI_API_KEY,
        model_name=MODEL,
    )


@router.post("/initialize")
def initialize_session() -> dict:
    session_id = str(uuid4())
    SESSIONS[session_id] = create_insight_agent()
    return {"session_id": session_id}


@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(session_id: str, payload: InsightAgentRequest):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    agent = SESSIONS[session_id]

    try:
        answer = agent.run(payload.user_input)
        return InsightAgentResponse(answer=answer)

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent error: {e}")


@router.get("/debug/links/{session_id}", include_in_schema=False)
def debug_get_links(session_id: str):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    agent = SESSIONS[session_id]
    last_results = agent.web.last_results
    links = [r.get("url") for r in last_results if r.get("url")]

    return {
        "session_id": session_id,
        "nb_links": len(links),
        "links": links,
    }
