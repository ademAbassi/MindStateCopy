# ai/src/agents/insight_agent/api/routes/insight_agent.py
from fastapi import APIRouter, HTTPException, Depends, Request, Query
from fastapi.responses import Response, StreamingResponse
from io import BytesIO
from sqlalchemy.orm import Session
from xhtml2pdf import pisa

from ...api.schemas.schemas import ConversationResponse, ConversationListResponse, ChatRequest, ChatResponse, HistoryResponse
from ...services.html_formatter import HTMLFormatter
from ...services.conversation_service import (create_conversation, get_conversation, list_conversations,
                                        delete_conversation, get_report, get_swot, get_chart_html, get_chart_image,
                                        get_conversation_messages, stream_agent_response, run_agent_non_streaming,
                                        get_conversation_charts)
from ...utils.logger import log

import ai.src.agents.insight_agent.tools.report as report_mod
import ai.src.agents.insight_agent.tools.swot as swot_mod
import ai.src.agents.insight_agent.tools.charts as charts_mod
from ai.src.data.db import get_db


router = APIRouter(prefix="/insight", tags=["Insight Agent"])


def _refresh_base_url(http_request: Request) -> None:
    """Push the public-facing scheme+host into every tool that builds URLs.

    Each tool reads BASE_URL from os.getenv once at import time; behind a
    reverse proxy (Caddy in prod) the only authoritative origin is what the
    client used to reach us, which we read from the incoming request after
    uvicorn applied --proxy-headers. We sync all three tool modules here so
    their generated signed URLs match the public host instead of leaking
    localhost:8000 or a stale .env value.
    """
    public = f"{http_request.url.scheme}://{http_request.url.netloc}"
    report_mod.BASE_URL = public
    swot_mod.BASE_URL = public
    charts_mod.BASE_URL = public


@router.post("/v2/chat", response_model=ChatResponse)
async def start_chat(
    request: ChatRequest,
    http_request: Request,
    db: Session = Depends(get_db),
):
    """Start a new conversation with persistent storage"""
    log.info(f"[INSIGHT_V2] Starting new chat - user_id: {request.user_id}, streaming: {request.streaming}")

    _refresh_base_url(http_request)
    
    # Create conversation in database
    conversation = create_conversation(user_id=request.user_id, title=request.question, db=db)
    
    if request.streaming:
        log.info(f"[INSIGHT_V2] Returning streaming response")
        return StreamingResponse(
            stream_agent_response(conversation.id, request.question, db),
            media_type="application/x-ndjson",
            headers={"X-Conversation-Id": conversation.id}
        )
    
    # Non-streaming mode
    result = await run_agent_non_streaming(conversation.id, request.question, db)
    
    log.info(f"[INSIGHT_V2] Conversation started - id: {conversation.id}")
    return ChatResponse(conversation_id=conversation.id, answer=result)


@router.post("/v2/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    request: ChatRequest,
    http_request: Request,
    db: Session = Depends(get_db),
):
    """Continue an existing conversation"""
    log.info(f"[INSIGHT_V2] Continuing chat - id: {conversation_id}, streaming: {request.streaming}")

    _refresh_base_url(http_request)
    
    # Verify ownership
    get_conversation(conversation_id, request.user_id, db)
    
    if request.streaming:
        log.info(f"[INSIGHT_V2] Returning streaming response")
        return StreamingResponse(
            stream_agent_response(conversation_id, request.question, db),
            media_type="application/x-ndjson",
            headers={"X-Conversation-Id": conversation_id}
        )
    
    # Non-streaming mode
    result = await run_agent_non_streaming(conversation_id, request.question, db)
    
    log.info(f"[INSIGHT_V2] Conversation continued - id: {conversation_id}")
    return ChatResponse(conversation_id=conversation_id, answer=result)


@router.get("/v2/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List conversations for a user with pagination"""
    log.info(f"[INSIGHT_V2] Listing conversations - user_id: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=conv.id,
                user_id=conv.user_id,
                title=conv.title,
                created_at=conv.created_at,
                updated_at=conv.updated_at
            )
            for conv in conversations
        ],
        total=total,
        limit=limit,
        offset=offset
    )


@router.get("/v2/conversations/{conversation_id}/messages", response_model=HistoryResponse)
def get_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Get all messages from a conversation"""
    log.info(f"[INSIGHT_V2] Getting messages - conversation_id: {conversation_id}")
    
    # Verify ownership
    get_conversation(conversation_id, user_id, db)
    
    return get_conversation_messages(conversation_id)


@router.delete("/v2/conversations/{conversation_id}", status_code=204)
def delete_conversation_endpoint(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a conversation"""
    log.info(f"[INSIGHT_V2] Deleting conversation - id: {conversation_id}")
    
    delete_conversation(conversation_id, user_id, db)
    
    return None


@router.get("/generated_report.pdf")
def get_generated_report(
        conversation_id: str = None,
        download: bool = False,
        db: Session = Depends(get_db),
):
    """Serves the generated report as HTML (view) or PDF (download)"""
    log.info(f"[INSIGHT_V2] Serving report - conversation_id: {conversation_id}, download: {download}")

    html_content = None

    if conversation_id:
        html_content = get_report(conversation_id, db)
        if html_content:
            log.debug(f"[INSIGHT_V2] Loaded report from database - conversation_id: {conversation_id}")

    if not html_content:
        log.warning("[INSIGHT_V2] Report content not found")
        raise HTTPException(status_code=404, detail="Report content not found")

    if download:
        sanitized_html = HTMLFormatter.clean_html_for_pdf(html_content)

        pdf_buffer = BytesIO()
        try:
            pisa_status = pisa.CreatePDF(sanitized_html, dest=pdf_buffer)
            if pisa_status.err:
                log.error(f"[INSIGHT_V2] Pisa Error: {pisa_status.err}")
                raise HTTPException(status_code=500, detail="PDF conversion failed")
        except Exception as e:
            log.exception("[INSIGHT_V2] PDF generation crashed")
            raise HTTPException(status_code=500, detail=f"PDF Engine Error: {str(e)}")

        pdf_content = pdf_buffer.getvalue()
        pdf_buffer.close()

        headers = {"Content-Disposition": 'attachment; filename="report.pdf"'}
        log.info(f"[INSIGHT_V2] Returning PDF report ({len(pdf_content)} bytes)")
        return Response(content=pdf_content, media_type="application/pdf", headers=headers)

    log.info("[INSIGHT_V2] Serving HTML report")
    return Response(content=html_content, media_type="text/html")


@router.get("/generated_swot.html")
def get_generated_swot(
        conversation_id: str = None,
        db: Session = Depends(get_db),
):
    """Serves the generated SWOT analysis as HTML"""
    log.info(f"[INSIGHT_V2] Serving SWOT - conversation_id: {conversation_id}")

    html_content = None

    if conversation_id:
        html_content = get_swot(conversation_id, db)
        if html_content:
            log.debug(f"[INSIGHT_V2] Loaded SWOT from database - conversation_id: {conversation_id}")

    if not html_content:
        log.warning("[INSIGHT_V2] SWOT content not found")
        raise HTTPException(status_code=404, detail="SWOT content not found")

    log.info("[INSIGHT_V2] Serving SWOT HTML")
    return Response(content=html_content, media_type="text/html")


@router.get("/generated_chart.html")
def get_generated_chart_html(
        conversation_id: str = None,
        db: Session = Depends(get_db),
):
    """Serves all generated charts for a conversation as an HTML gallery"""
    log.info(f"[INSIGHT_V2] Serving charts gallery - conversation_id: {conversation_id}")

    if not conversation_id:
        raise HTTPException(status_code=400, detail="conversation_id is required")

    charts = get_conversation_charts(conversation_id, db)
    
    if not charts:
        log.warning("[INSIGHT_V2] No charts found for conversation")
        raise HTTPException(status_code=404, detail="No charts found for this conversation")

    # Build a simple gallery HTML
    html_parts = ["""
    <html>
    <head>
        <title>Benchmark Agent - Charts Gallery</title>
        <style>
            body { font-family: 'Inter', sans-serif; background: #f8fafc; color: #1e293b; padding: 40px; }
            .container { max-width: 1000px; margin: 0 auto; }
            .chart-card { background: white; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); padding: 24px; margin-bottom: 40px; }
            h1 { font-size: 2.5rem; margin-bottom: 20px; }
            h2 { color: #0f172a; margin-top: 0; }
            img { max-width: 100%; height: auto; border-radius: 8px; }
            .interactive-chart { border: none; width: 100%; height: 500px; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>Analysis Visualizations</h1>
    """]

    for chart in charts:
        html_parts.append(f'<div class="chart-card">')
        html_parts.append(f'<h2>{chart.title}</h2>')
        
        if chart.chart_type == 'image':
            img_src = chart.content
            if not img_src.startswith('data:image'):
                img_src = f"data:image/png;base64,{img_src}"
            html_parts.append(f'<img src="{img_src}" alt="{chart.title}">')
        else:
            # For Altair/HTML charts, we use an iframe or embed directly
            # Embedding directly is easier for a gallery
            html_parts.append(f'<div class="interactive-container">{chart.content}</div>')
        
        html_parts.append('</div>')

    html_parts.append("</div></body></html>")
    
    full_html = "".join(html_parts)
    return Response(content=full_html, media_type="text/html")


@router.get("/generated_chart.png")
def get_generated_chart_image(
        conversation_id: str = None,
        db: Session = Depends(get_db),
):
    """Serves the generated static chart as PNG image"""
    import base64
    
    log.info(f"[INSIGHT_V2] Serving chart PNG - conversation_id: {conversation_id}")

    base64_content = None

    if conversation_id:
        base64_content = get_chart_image(conversation_id, db)
        if base64_content:
            log.debug(f"[INSIGHT_V2] Loaded chart image from database - conversation_id: {conversation_id}")

    if not base64_content:
        log.warning("[INSIGHT_V2] Chart image content not found")
        raise HTTPException(status_code=404, detail="Chart image content not found")

    # Decode base64 to binary
    image_bytes = base64.b64decode(base64_content)

    log.info(f"[INSIGHT_V2] Serving chart PNG ({len(image_bytes)} bytes)")
    return Response(content=image_bytes, media_type="image/png")


