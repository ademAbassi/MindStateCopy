# ai/src/agents/insight_agent/api/routes/insight_agent.py
import os
from uuid import uuid4
from fastapi import APIRouter, HTTPException
from openai import OpenAI

from ai.src.agents.insight_agent.agent import run_insight_agent
from ai.src.agents.insight_agent.prompt import SYSTEM_PROMPT
from ai.src.agents.insight_agent.api.schemas.insight_agent import InsightAgentResponse
from ai.src.agents.insight_agent.utils.logger import log

from dotenv import load_dotenv

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
MODEL = "gpt-4o-mini"


router = APIRouter( prefix="/api/insight-agent", tags=["Insight Agent"])

SESSIONS: dict[str, dict] = {}


@router.post("/initialize")
def initialize_session() -> dict:
    """Initialize a new conversation session."""
    if not OPENAI_API_KEY:
        raise HTTPException(500, "Missing API key")
    
    session_id = str(uuid4())
    SESSIONS[session_id] = {
        "client": OpenAI(api_key=OPENAI_API_KEY),
        "messages": [{"role": "system", "content": SYSTEM_PROMPT}]
    }
    log.info(f"New session created: {session_id}")
    return {"session_id": session_id}


@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(session_id: str, user_input: str):
    """Send a message to the agent and get a response."""
    if session_id not in SESSIONS:
        raise HTTPException(404, "Invalid session_id")

    session = SESSIONS[session_id]
    
    # Add user message to session history
    session["messages"].append({
        "role": "user",
        "content": user_input
    })

    try:
        # Single API call with message history
        answer = run_insight_agent(
            client=session["client"],
            model=MODEL,
            messages=session["messages"]
        )
        
        # Add assistant response to session history
        session["messages"].append({
            "role": "assistant",
            "content": answer
        })
        
        return InsightAgentResponse(answer=answer)
        
    except Exception as e:
        log.error(f"Error in session {session_id}: {e}")
        raise HTTPException(500, f"Agent error: {e}")
