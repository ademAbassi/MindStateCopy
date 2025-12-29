# ai/src/agents/insight_agent/api/routes/insight_agent.py

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import asyncio
import logging

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import (
    InitializeResponse,
    TalkRequest,
    TalkResponse,
)
from ai.src.agents.insight_agent.agent import agent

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


# =====================================================
# TALK TO AGENT
# =====================================================
@router.post("/talk", response_model=TalkResponse)
async def talk(request: TalkRequest, db: Session = Depends(get_db)):

    chat = db.query(InsightChat).filter(
        InsightChat.session_id == request.session_id
    ).first()

    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    loop = asyncio.get_event_loop()

    # Invocation réelle de l’agent autonome
    result = await loop.run_in_executor(
        None,
        lambda: agent.invoke({
            "messages": [
                {"role": "user", "content": request.question}
            ]
        })
    )

    # Extraction du texte final
    if isinstance(result, dict):
        if "output" in result:
            answer = result["output"]
        elif "messages" in result and result["messages"]:
            answer = result["messages"][-1].content
        else:
            raise HTTPException(500, "Unexpected agent output format")
    else:
        answer = str(result)

    # Persistance texte uniquement
    chat.msgs.append({
        "question": request.question,
        "answer": answer,
    })
    db.commit()

    return TalkResponse(answer=answer)

from fastapi.responses import FileResponse
import os

@router.get("/chart", summary="Open last generated interactive chart")
def get_chart():
    chart_path = "interactive_chart.html"

    if not os.path.exists(chart_path):
        raise HTTPException(
            status_code=404,
            detail="No chart has been generated yet"
        )

    return FileResponse(
        chart_path,
        media_type="text/html"
    )
