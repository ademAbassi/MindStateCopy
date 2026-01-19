# ai/src/agents/insight_agent/api/routes/insight_agent.py
import asyncio
import os

from fastapi import APIRouter, HTTPException, Depends, Request
from fastapi.responses import StreamingResponse, Response
from io import BytesIO
from sqlalchemy.orm import Session
from xhtml2pdf import pisa

from ...agent.agent import create_insight_agent
from ...api.schemas.schemas import InitializeResponse, TalkRequest, TalkResponse
from ...db.models import InsightChat
from ...services.html_formatter import HTMLFormatter
from ...streaming import streaming
from ...tools.report import LATEST_REPORTS
from ...utils.logger import log

import ai.src.agents.insight_agent.tools.report as report_mod
from ai.src.data.db import get_db


# Output directory for reports
OUTPUTS_DIR = os.path.join(os.path.dirname(__file__), "../../outputs")

router = APIRouter(prefix="/insight", tags=["Insight Agent"])


@router.post("/initialize", response_model=InitializeResponse)
def initialize(db: Session = Depends(get_db)):
    """Initialize a new chat session."""
    log.info("Initializing new insight chat session")
    
    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)
    
    log.debug("Created session: %s", chat.session_id)
    return InitializeResponse(session_id=chat.session_id)


@router.post("/talk")
async def talk(
        http_request: Request,
        request: TalkRequest,
        db: Session = Depends(get_db),
):
    """Handle chat messages with streaming or JSON response."""
    # Update the dynamic base URL for report generation
    report_mod.BASE_URL = f"{http_request.url.scheme}://{http_request.url.netloc}"
    
    accept = http_request.headers.get("accept", "")
    wants_stream = "text/event-stream" in accept

    log.info("Processing talk request, streaming=%s", wants_stream)

    # Create fresh agent for each request
    agent = create_insight_agent()

    # STREAMING MODE (SSE)
    if wants_stream:
        return StreamingResponse(
            streaming(
                agent=agent,
                messages=[{"role": "user", "content": request.question}]
            ),
            media_type="text/event-stream",
        )

    # JSON MODE (non-streaming)
    chat = db.query(InsightChat).filter(
        InsightChat.session_id == request.session_id
    ).first()

    if not chat:
        log.warning("Session not found: %s", request.session_id)
        raise HTTPException(status_code=404, detail="Session not found")

    def get_full_response():
        """Consume the streaming generator and collect full response."""
        response_chunks = []
        try:
            for chunk in streaming(
                    agent=agent,
                    messages=[{"role": "user", "content": request.question}]
            ):
                clean_chunk = chunk.replace("data: ", "").replace("\n\n", "")
                if clean_chunk:
                    response_chunks.append(clean_chunk)
        except Exception as e:
            log.error("Error during streaming execution: %s", e)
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

    log.debug("Stored response for session %s", request.session_id)
    return TalkResponse(answer=result)


@router.get("/generated_report.pdf")
def get_generated_report(
        session_id: str = None,
        query: str = "latest",
):
    """Serves the generated report as a PDF download."""
    log.info("Serving PDF report, query=%s", query)

    html_content = None

    # 1. Try serving from in-memory store first
    if query == "latest" and "latest" in LATEST_REPORTS:
        html_content = LATEST_REPORTS["latest"]
    elif query in LATEST_REPORTS:
        html_content = LATEST_REPORTS[query]
    elif "latest" in LATEST_REPORTS and not session_id:
        html_content = LATEST_REPORTS["latest"]

    # 2. Fallback to disk if not in memory
    if not html_content:
        report_path = os.path.join(OUTPUTS_DIR, "generated_report.html")

        if os.path.exists(report_path):
            with open(report_path, "r", encoding="utf-8") as f:
                html_content = f.read()
            log.debug("Loaded report from disk: %s", report_path)

    if not html_content:
        log.warning("Report content not found")
        raise HTTPException(status_code=404, detail="Report content not found")

    # 3. Sanitize HTML for PDF conversion
    sanitized_html = HTMLFormatter.clean_html_for_pdf(html_content)

    # 4. Convert HTML to PDF
    pdf_buffer = BytesIO()
    try:
        pisa_status = pisa.CreatePDF(sanitized_html, dest=pdf_buffer)
        if pisa_status.err:
            log.error("Pisa Error: %s", pisa_status.err)
            raise HTTPException(status_code=500, detail="PDF conversion failed")
    except Exception as e:
        log.exception("PDF generation crashed")
        raise HTTPException(status_code=500, detail=f"PDF Engine Error: {str(e)}")

    pdf_content = pdf_buffer.getvalue()
    pdf_buffer.close()

    # 5. Return as PDF with download header
    headers = {
        "Content-Disposition": 'attachment; filename="report.pdf"'
    }
    
    log.info("Returning PDF report (%d bytes)", len(pdf_content))
    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers=headers
    )
