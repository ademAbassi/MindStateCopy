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
from xhtml2pdf import pisa
import re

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
from ai.src.agents.insight_agent.agent import run_insight_agent, agent, LATEST_REPORTS, CHARTS_DIR, BASE_URL
import ai.src.agents.insight_agent.agent as agent_mod


@router.post("/talk")
async def talk(
        http_request: Request,
        request: TalkRequest,
        db: Session = Depends(get_db),
):
    # Update the dynamic base URL for the agent to know where to open the browser
    agent_mod.BASE_URL = f"{http_request.url.scheme}://{http_request.url.netloc}"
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


def clean_html_for_pdf(html: str) -> str:
    """Resolves CSS variables and removes external fonts for xhtml2pdf compatibility"""
    # 1. Remove :root block to prevent parser confusion
    html = re.sub(r':root\s*\{[^}]*\}', '', html, flags=re.DOTALL)

    # 2. Resolve CSS Variables (xhtml2pdf doesn't support them)
    replacements = {
        r'var\(--primary-color\)': "#0f172a",
        r'var\(--secondary-color\)': "#1e293b",
        r'var\(--accent-color\)': "#3b82f6",
        r'var\(--text-color\)': "#334155",
        r'var\(--bg-color\)': "#f8fafc",
        r'var\(--card-bg\)': "#ffffff",
        r'var\(--border-color\)': "#e2e8f0",
    }
    for var_pattern, val in replacements.items():
        html = re.sub(var_pattern, val, html)

    # 3. Remove external Google fonts that cause TTFErrors/network delays
    html = re.sub(r'<link[^>]+fonts\.googleapis\.com[^>]*>', '', html)
    html = re.sub(r'<link[^>]+fonts\.gstatic\.com[^>]*>', '', html)
    
    # 4. Remove the download button from the PDF
    html = re.sub(r'<div[^>]*class="no-print"[^>]*>.*?</div>', '', html, flags=re.DOTALL)

    # 5. Add PDF-specific overrides (xhtml2pdf ignores flex/grid)
    pdf_overrides = """
    <style>
        @page { size: a4; margin: 1.5cm; }
        body { font-family: Helvetica, Arial, sans-serif; }
        .container { width: 100% !important; max-width: 100% !important; padding: 0 !important; }
        .grid-container { display: block !important; }
        .chart-card { display: block !important; margin-bottom: 30px; page-break-inside: avoid; border: 1px solid #e2e8f0; }
        .section { page-break-inside: avoid; margin-bottom: 20px; background: #ffffff; border: 1px solid #e2e8f0; padding: 20px; }
        .market-metrics { display: block !important; width: 100%; }
        .metric-card { display: inline-block !important; width: 30%; background: #ffffff; border: 1px solid #e2e8f0; padding: 10px; margin: 5px; text-align: center; }
        h1 { font-size: 22pt; color: #0f172a; }
        h2 { font-size: 18pt; color: #1e293b; border-bottom: 2px solid #3b82f6; }
        .key-stat { font-size: 20pt; color: #3b82f6; }
        img { max-width: 450px !important; height: auto !important; }
    </style>
    """
    html = html.replace("</head>", pdf_overrides + "</head>")
    return html



@router.get("/generated_report.pdf")
def get_generated_report(
        session_id: str = None,
        query: str = "latest",
        db: Session = Depends(get_db)
):
    """Serves the generated report as a PDF download"""

    html_content = None

    # 1. Try serving from In-Memory store first
    if query == "latest" and "latest" in LATEST_REPORTS:
        html_content = LATEST_REPORTS["latest"]
    elif query in LATEST_REPORTS:
        html_content = LATEST_REPORTS[query]
    elif "latest" in LATEST_REPORTS and not session_id:
        html_content = LATEST_REPORTS["latest"]

    # 2. Fallback to Disk if not in memory
    if not html_content:
        report_file = "generated_report.html"
        report_path = os.path.join(CHARTS_DIR, report_file)

        if os.path.exists(report_path):
            with open(report_path, "r", encoding="utf-8") as f:
                html_content = f.read()

    if not html_content:
        raise HTTPException(status_code=404, detail="Report content not found")

    # 3. Sanitize HTML for PDF conversion
    sanitized_html = clean_html_for_pdf(html_content)

    # 4. Convert HTML to PDF
    pdf_buffer = BytesIO()
    try:
        pisa_status = pisa.CreatePDF(sanitized_html, dest=pdf_buffer)
        if pisa_status.err:
            log.error(f"Pisa Error: {pisa_status.err}")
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
    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers=headers
    )
