# ai/src/agents/insight_agent/api/routes/insight_agent.py
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import asyncio
import logging
from fastapi import Request
from fastapi.responses import StreamingResponse
import os
import threading
import queue
from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import (
    InitializeResponse,
    TalkRequest,
    TalkResponse,
)
from typing import Dict
from io import BytesIO

REPORT_STORE: Dict[str, BytesIO] = {}


log = logging.getLogger("insight_agent")

router = APIRouter(prefix="/insight", tags=["Insight Agent"])
# =====================================================
# INIT SESSION
# =====================================================
@router.post("/initialize", response_model=InitializeResponse)
def initialize(db: Session = Depends(get_db)):
    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return InitializeResponse(session_id=chat.session_id)
from ai.src.agents.insight_agent.streaming import streaming
from ai.src.agents.insight_agent.agent import run_insight_agent, agent  # Importer 'agent'

@router.post("/talk")
async def talk(
    http_request: Request,
    request: TalkRequest,
    db: Session = Depends(get_db),
):
    accept = http_request.headers.get("accept", "")
    wants_stream = "text/event-stream" in accept


    # MODE STREAMING SSE
    if wants_stream:
        return StreamingResponse(
            streaming(
                agent=agent,  # Utiliser l'agent LangChain
                messages=[{"role": "user", "content": request.question}]
            ),
            media_type="text/event-stream",
        )

    # MODE JSON CLASSIQUE
    chat = db.query(InsightChat).filter(
        InsightChat.session_id == request.session_id
    ).first()

    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    # Exécution sans streaming
    result = await asyncio.get_event_loop().run_in_executor(
        None,
        lambda: run_insight_agent(request.question, emit=None)
    )

    chat.msgs.append({
        "question": request.question,
        "answer": result,
    })
    db.commit()

    return TalkResponse(answer=result)