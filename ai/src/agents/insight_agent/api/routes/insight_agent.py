# ai/src/agents/insight_agent/api/routes/insight_agent.py

from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from sqlalchemy.orm import Session
from datetime import datetime, timezone

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import InitializeResponse, TalkRequest, TalkResponse
from ai.src.agents.insight_agent.agent import run_insight_agent, generate_report_for_question

# Security scheme pour Swagger et endpoints
security = HTTPBearer(auto_error=False)

router = APIRouter(prefix="/insight", tags=["Insight Agent"])


@router.post("/initialize", response_model=InitializeResponse)
def initialize(
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    if credentials:
        token = credentials.credentials
        print("Token reçu sur /initialize:", token)

    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)

    return InitializeResponse(session_id=chat.session_id)


@router.post("/talk", response_model=TalkResponse)
async def talk(
    request: TalkRequest,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    if credentials:
        token = credentials.credentials
        print("Token reçu sur /talk:", token)

    chat = db.query(InsightChat).filter(InsightChat.session_id == request.session_id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    answer = await run_insight_agent(request.question)

    chat.msgs.append({
        "question": request.question,
        "answer": answer,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    chat.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(chat)

    return TalkResponse(answer=answer)


@router.post("/report", response_model=TalkResponse)
async def report(
    request: TalkRequest,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
):
    """
    Génère un rapport détaillé basé sur l'analyse web approfondie de la question.
    Le rapport inclut synthèse, SWOT, graphiques et sections détaillées.
    """
    if credentials:
        token = credentials.credentials
        print("Token reçu sur /report:", token)

    chat = db.query(InsightChat).filter(InsightChat.session_id == request.session_id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    # Génération du rapport
    pdf_path, summary_text = await generate_report_for_question(request.question)

    chat.msgs.append({
        "question": request.question,
        "answer": summary_text,
        "report_pdf": pdf_path,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    chat.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(chat)

    return TalkResponse(answer=summary_text)
