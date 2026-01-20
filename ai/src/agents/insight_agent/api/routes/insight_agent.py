# ai/src/agents/insight_agent/api/routes/insight_agent.py
import asyncio
import os

from fastapi import APIRouter, HTTPException, Depends, Request, Form, Query
from fastapi.responses import Response
from io import BytesIO
from sqlalchemy.orm import Session
from xhtml2pdf import pisa

from ...agent.agent import create_insight_agent
from ...api.schemas.schemas import ConversationResponse, ConversationListResponse, ChatResponse
from ...services.html_formatter import HTMLFormatter
from ...services.conversation_service import (create_conversation, get_conversation, list_conversations,
                                               delete_conversation, get_report)
from ...streaming import streaming
from ...tools.report import LATEST_REPORTS
from ...utils.logger import log

import ai.src.agents.insight_agent.tools.report as report_mod
from ai.src.data.db import get_db


# Output directory for reports
OUTPUTS_DIR = os.path.join(os.path.dirname(__file__), "../../outputs")

router = APIRouter(prefix="/insight", tags=["Insight Agent"])


@router.post("/v2/chat", response_model=ChatResponse)
async def start_chat(
    http_request: Request,
    user_id: str = Form(...),
    question: str = Form(...),
    db: Session = Depends(get_db),
):
    """Start a new conversation with persistent storage"""
    log.info(f"[INSIGHT_V2] Starting new conversation - user_id: {user_id}")
    
    # Update base URL for report generation
    report_mod.BASE_URL = f"{http_request.url.scheme}://{http_request.url.netloc}"
    
    # Create conversation in database
    conversation = create_conversation(user_id=user_id, title=question, db=db)
    
    # Create agent
    agent = create_insight_agent()
    
    def get_full_response():
        response_chunks = []
        try:
            for chunk in streaming(
                agent=agent,
                messages=[{"role": "user", "content": question}]
            ):
                clean_chunk = chunk.replace("data: ", "").replace("\n\n", "")
                if clean_chunk:
                    response_chunks.append(clean_chunk)
        except Exception as e:
            log.error(f"[INSIGHT_V2] Streaming error: {e}")
            raise
        return "".join(response_chunks)
    
    # Run agent
    result = await asyncio.get_event_loop().run_in_executor(
        None,
        get_full_response
    )
    
    # Store message in conversation
    conversation.msgs.append({
        "question": question,
        "answer": result,
    })
    db.commit()
    
    log.info(f"[INSIGHT_V2] Conversation started - id: {conversation.id}")
    return ChatResponse(conversation_id=conversation.id, answer=result)


@router.post("/v2/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    http_request: Request,
    user_id: str = Form(...),
    question: str = Form(...),
    db: Session = Depends(get_db),
):
    """Continue an existing conversation"""
    log.info(f"[INSIGHT_V2] Continuing conversation - id: {conversation_id}")
    
    # Update base URL
    report_mod.BASE_URL = f"{http_request.url.scheme}://{http_request.url.netloc}"
    
    # Verify ownership and get conversation with history
    conversation = get_conversation(conversation_id, user_id, db)

    # Build messages from conversation history
    messages = []
    for msg in conversation.msgs:
        # Add user question
        messages.append({"role": "user", "content": msg.get("question", "")})
        # Add assistant answer
        messages.append({"role": "assistant", "content": msg.get("answer", "")})
    
    # Add the new question
    messages.append({"role": "user", "content": question})
    
    log.debug(f"[INSIGHT_V2] Passing {len(messages)} messages to agent")

    # Create agent
    agent = create_insight_agent()
    breakpoint()
    def get_full_response():
        response_chunks = []
        try:
            for chunk in streaming(
                agent=agent,
                messages=messages  # Pass full history
            ):
                clean_chunk = chunk.replace("data: ", "").replace("\n\n", "")
                if clean_chunk:
                    response_chunks.append(clean_chunk)
        except Exception as e:
            log.error(f"[INSIGHT_V2] Streaming error: {e}")
            raise
        return "".join(response_chunks)
    
    # Run agent
    result = await asyncio.get_event_loop().run_in_executor(
        None,
        get_full_response
    )
    
    # Append message to conversation
    conversation.msgs.append({
        "question": question,
        "answer": result,
    })
    db.commit()
    
    log.info(f"[INSIGHT_V2] Conversation continued - id: {conversation_id}")
    return ChatResponse(conversation_id=conversation.id, answer=result)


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
        session_id: str = None,
        conversation_id: str = None,
        query: str = "latest",
        db: Session = Depends(get_db),
):
    """Serves the generated report as a PDF download."""
    log.info("Serving PDF report, query=%s", query)

    html_content = None

    # 1. Try from database first (V2)
    if conversation_id:
        html_content = get_report(conversation_id, db)
        if html_content:
            log.debug("Loaded report from database - conversation_id: %s", conversation_id)

    # 2. Try in-memory store (legacy)
    if not html_content:
        if query == "latest" and "latest" in LATEST_REPORTS:
            html_content = LATEST_REPORTS["latest"]
        elif query in LATEST_REPORTS:
            html_content = LATEST_REPORTS[query]
        elif "latest" in LATEST_REPORTS and not session_id:
            html_content = LATEST_REPORTS["latest"]

    # 3. Fallback to disk
    if not html_content:
        report_path = os.path.join(OUTPUTS_DIR, "generated_report.html")

        if os.path.exists(report_path):
            with open(report_path, "r", encoding="utf-8") as f:
                html_content = f.read()
            log.debug("Loaded report from disk: %s", report_path)

    if not html_content:
        log.warning("Report content not found")
        raise HTTPException(status_code=404, detail="Report content not found")

    # 4. Sanitize HTML for PDF conversion
    sanitized_html = HTMLFormatter.clean_html_for_pdf(html_content)

    # 5. Convert HTML to PDF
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

    # 6. Return as PDF with download header
    headers = {
        "Content-Disposition": 'attachment; filename="report.pdf"'
    }

    log.info("Returning PDF report (%d bytes)", len(pdf_content))
    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers=headers
    )
