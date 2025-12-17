# ai/src/agents/insight_agent/api/routes/insight_agent.py

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InitializeResponse, TalkRequest, TalkResponse
)
from ai.src.agents.insight_agent.agent import run_insight_agent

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

# ---------------- Talk endpoint ----------------

@router.post("/talk", response_model=TalkResponse)
async def talk(request: TalkRequest, db: Session = Depends(get_db)):
    """
    Reçoit la question de l'utilisateur, appelle l'agent autonome
    qui effectue les recherches nécessaires et renvoie une réponse
    concise, reformulée et correcte.
    """
    # Vérifie que la session existe
    chat = db.query(InsightChat).filter(InsightChat.session_id == request.session_id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    # Appel à l'agent autonome
    answer = await run_insight_agent(request.question)

    # Stocke la conversation
    chat.msgs.append({
        "question": request.question,
        "answer": answer
    })
    db.commit()
    db.refresh(chat)

    return TalkResponse(answer=answer)
