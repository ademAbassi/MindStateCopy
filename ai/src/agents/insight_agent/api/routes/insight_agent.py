# ai/src/agents/insight_agent/api/routes/insight_agent.py

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import asyncio
import logging

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InitializeResponse, TalkRequest, TalkResponse
)
from ai.src.agents.insight_agent.agent import run_insight_agent

log = logging.getLogger("insight_agent")

router = APIRouter(prefix="/insight", tags=["Insight Agent"])

# ---------------- Initialize session ----------------
@router.post("/initialize", response_model=InitializeResponse)
def initialize(db: Session = Depends(get_db)):
    """
    Crée une nouvelle session de chat pour l'utilisateur
    et renvoie un session_id unique.
    """
    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return InitializeResponse(session_id=chat.session_id)

@router.post("/talk", response_model=TalkResponse)
async def talk(request: TalkRequest, db: Session = Depends(get_db)):
    # Vérifie que la session existe
    chat = db.query(InsightChat).filter(InsightChat.session_id == request.session_id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    try:
        # Exécute le run_insight_agent synchrone dans un executor pour ne pas bloquer
        loop = asyncio.get_event_loop()
        answer = await loop.run_in_executor(None, run_insight_agent, request.question)
    except Exception as e:
        log.error(f"Talk endpoint failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

    # Stocke la conversation (answer est maintenant une chaîne, pas une coroutine)
    chat.msgs.append({
        "question": request.question,
        "answer": answer
    })
    db.commit()
    db.refresh(chat)

    return TalkResponse(answer=answer)
