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
from fastapi.responses import Response
from base64 import b64decode
LATEST_REPORT_PDF: bytes | None = None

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
from ai.src.agents.insight_agent.agent import run_insight_agent, agent, CHARTS_DIR  # Import CHARTS_DIR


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

    # Exécution sans streaming - consume the generator to get full text
    def get_full_response():
        """Consume the streaming generator and collect full response"""
        response_chunks = []
        try:
            for chunk in streaming(
                    agent=agent,
                    messages=[{"role": "user", "content": request.question}]
            ):
                # Remove SSE formatting ("data: " prefix and "\n\n" suffix)
                clean_chunk = chunk.replace("data: ", "").replace("\n\n", "")
                if clean_chunk:  # Only add non-empty chunks
                    response_chunks.append(clean_chunk)
        except Exception as e:
            log.error(f"Error during streaming execution: {e}")
            raise

        return "".join(response_chunks)

    # Run in executor to avoid blocking
    result = await asyncio.get_event_loop().run_in_executor(
        None,
        get_full_response
    )

    # Store in database
    chat.msgs.append({
        "question": request.question,
        "answer": result,
    })
    db.commit()

    # 🔥 PDF DETECTION
    if "generated_report.html" in result or "generated_report.pdf" in result:
        # Store session and query for the report endpoint
        REPORT_STORE[request.session_id] = {
            "query": request.question,
            "generated": True
        }

    return TalkResponse(answer=result)


@router.get("/generated_report.pdf")
def get_generated_report(
        session_id: str,
        query: str,
        db: Session = Depends(get_db)
):
    """Serves the generated PDF report"""

    # Verify session exists
    if session_id not in REPORT_STORE:
        raise HTTPException(status_code=404, detail="Session not found or report not generated")

    # Check if report file exists
    # Support both PDF and HTML (though serving HTML as PDF might be weird, 
    # but the tool currently logic suggests it might want either)
    report_file = "generated_report.pdf" if "pdf" in query.lower() else "generated_report.html"
    report_path = os.path.join(CHARTS_DIR, report_file)
    
    # Fallback if PDF is requested but not found
    if report_file == "generated_report.pdf" and not os.path.exists(report_path):
        report_file = "generated_report.html"
        report_path = os.path.join(CHARTS_DIR, report_file)

    if not os.path.exists(report_path):
        raise HTTPException(status_code=404, detail=f"Report file not found at {report_path}")

    # Read and serve
    with open(report_path, "rb") as f:
        content = f.read()

    media_type = "application/pdf" if report_file.endswith(".pdf") else "text/html"
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'inline; filename="{report_file}"'
        }
    )
