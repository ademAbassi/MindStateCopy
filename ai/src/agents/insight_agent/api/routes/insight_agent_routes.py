from typing import Dict
from uuid import uuid4

from fastapi import APIRouter, HTTPException

from ai.src.agents.insight_agent.agent import DataCollectionAgent
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InsightAgentRequest,
    InsightAgentResponse,
)
from ai.src.agents.insight_agent.config import (
    OPENAI_API_KEY,
    MODEL,
    DEFAULT_RESULTS,
)

router = APIRouter(
    prefix="/api/insight-agent",
    tags=["Insight Agent"],
)

SESSIONS: Dict[str, DataCollectionAgent] = {}


def create_insight_agent() -> DataCollectionAgent:
    if not OPENAI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Missing OPENAI_API_KEY_MARKET_ANALYSIS_AGENT in environment.",
        )

    return DataCollectionAgent(
        api_key=OPENAI_API_KEY,
        model_name=MODEL,
        num_results=DEFAULT_RESULTS,
    )


@router.post("/initialize")
def initialize_session():
    session_id = str(uuid4())
    agent = create_insight_agent()
    SESSIONS[session_id] = agent
    return {"session_id": session_id}


@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(
    session_id: str,
    payload: InsightAgentRequest,
):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    agent = SESSIONS[session_id]

    try:
        answer = agent.run(payload.user_input)
        return InsightAgentResponse(answer=answer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent error: {e}")
