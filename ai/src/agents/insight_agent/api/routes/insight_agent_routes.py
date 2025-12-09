import logging
from uuid import uuid4
from fastapi import APIRouter, HTTPException

from ai.src.agents.insight_agent.agent import AutonomousInsightAgent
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

SESSIONS: dict[str, AutonomousInsightAgent] = {}

def create_insight_agent() -> AutonomousInsightAgent:
    if not OPENAI_API_KEY:
        raise HTTPException(500, "Missing API key")
    logger.info("🧠 New AutonomousInsightAgent instance created")
    return AutonomousInsightAgent(api_key=OPENAI_API_KEY, model_name=MODEL)

@router.post("/initialize")
def initialize_session() -> dict:
    session_id = str(uuid4())
    SESSIONS[session_id] = create_insight_agent()
    return {"session_id": session_id}

@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(session_id: str, payload: InsightAgentRequest):
    if session_id not in SESSIONS:
        raise HTTPException(404, "Invalid session_id")

    agent = SESSIONS[session_id]

    try:
        answer = agent.run(payload.user_input)
        return InsightAgentResponse(answer=answer)
    except Exception as e:
        raise HTTPException(500, f"Agent error: {e}")

@router.get("/debug/links/{session_id}", include_in_schema=False)
def debug_get_links(session_id: str):
    if session_id not in SESSIONS:
        raise HTTPException(404, "Invalid session_id")
    agent = SESSIONS[session_id]
    links = [r.get("url") for r in getattr(agent.web, "last_results", []) if r.get("url")]
    return {
        "session_id": session_id,
        "nb_links": len(links),
        "links": links,
    }
