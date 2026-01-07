# ai/src/agents/insight_agent/api/routes/insight_agent.py
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import asyncio
import logging
from ai.src.agents.insight_agent.agent import run_insight_agent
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
# =====================================================
# TALK TO AGENT
# =====================================================
def stream_agent(question: str):
    q = queue.Queue()

    def emit(token: str):
        q.put(token)

    def run():
        try:
            run_insight_agent(question, emit=emit)
        finally:
            q.put(None)  # END SIGNAL

    threading.Thread(target=run, daemon=True).start()

    while True:
        item = q.get()
        if item is None:
            break
        yield f"data: {item}\n\n"


@router.post("/talk", response_model=TalkResponse)
async def talk(
    http_request: Request,
    request: TalkRequest,
    db: Session = Depends(get_db),
):
    accept = http_request.headers.get("accept", "")
    wants_stream = "text/event-stream" in accept

    # =====================================================
    # STREAMING MODE (SSE)
    # =====================================================
    if wants_stream:
        return StreamingResponse(
            stream_agent(request.question),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
            },
        )

    # =====================================================
    # CLASSIC MODE (JSON)
    # =====================================================
    chat = db.query(InsightChat).filter(
        InsightChat.session_id == request.session_id
    ).first()

    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    result = await asyncio.get_event_loop().run_in_executor(
        None,
        lambda: run_insight_agent(request.question)
    )

    chat.msgs.append({
        "question": request.question,
        "answer": result,
    })
    db.commit()

    return TalkResponse(answer=result)

from fastapi.responses import StreamingResponse

@router.get("/report")
def download_latest_report():
    file_path = os.path.join(os.getcwd(), "reports", "latest_report.pdf")

    if not os.path.exists(file_path):
        raise HTTPException(
            status_code=404,
            detail="No report generated yet"
        )

    return StreamingResponse(
        open(file_path, "rb"),
        media_type="application/pdf",
        headers={
            # inline = ouvre dans le navigateur
            "Content-Disposition": "inline; filename=benchmark_report.pdf"
        }
    )
