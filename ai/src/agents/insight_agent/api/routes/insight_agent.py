# ai/src/agents/insight_agent/api/routes/insight_agent.py
import os
from uuid import uuid4
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from dotenv import load_dotenv

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.agent import run_insight_agent
from ai.src.agents.insight_agent.api.schemas.insight_agent import InsightAgentResponse
from ai.src.agents.insight_agent.utils.logger import log

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
MODEL = "gpt-4o-mini"
SESSIONS: dict[str, dict] = {}

router = APIRouter(prefix="/api/insight-agent", tags=["Insight Agent"])


@router.post("/initialize")
def initialize_session(db: Session = Depends(get_db)) -> dict:
    if not OPENAI_API_KEY:
        raise HTTPException(500, "Missing API key")

    session_id = str(uuid4())

    # Crée juste une ligne en DB pour cette session (msgs vide)
    db.add(InsightChat(session_id=session_id, msgs=[]))
    db.commit()

    log.info(f"New session created: {session_id}")
    return {"session_id": session_id}

@router.post("/talk/{session_id}", response_model=InsightAgentResponse)
async def talk_to_agent(session_id: str, user_input: str, db: Session = Depends(get_db)):
    if session_id not in SESSIONS:
        raise HTTPException(404, "Invalid session_id")

    session = SESSIONS[session_id]
    session["messages"].append({"role": "user", "content": user_input})

    # Sauvegarde du message utilisateur dans la DB
    db.add(InsightChat(session_id=session_id, role="user", content=user_input))
    db.commit()

    try:
        answer = run_insight_agent(
            client=session.get("client"),
            model=MODEL,
            messages=session["messages"]
        )

        session["messages"].append({"role": "assistant", "content": answer})

        # Sauvegarde de la réponse assistant dans la DB
        db.add(InsightChat(session_id=session_id, role="assistant", content=answer))
        db.commit()
        return InsightAgentResponse(answer=answer)


    except Exception as e:
        log.error(f"Error in session {session_id}: {e}")
        raise HTTPException(500, f"Agent error: {e}")
