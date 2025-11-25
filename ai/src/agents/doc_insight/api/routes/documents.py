import tempfile
from fastapi import APIRouter, UploadFile, File, HTTPException, status, Form
from ai.src.agents.doc_insight.api.schemas.document import (
    StartSessionResponse,
    AskResponse,
    Message,
    HistoryResponse
)
from ai.src.agents.doc_insight.services.parser import Parser
from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.agents.doc_insight.services.document_service import document_service
import os
from uuid import uuid4
from ai.src.agents.doc_insight.utils.logger import log
from ai.src.data.db import engine
from ai.src.data.db import get_db
from fastapi import Depends
import json
from sqlalchemy.orm import Session
from ai.src.agents.doc_insight.db.models import History

router = APIRouter(prefix="/api/documents", tags=["Document Insight Agent"])

ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
}

# ========== Route: Start Session: Load document + initialize agent ==========
@router.post("/upload", response_model=StartSessionResponse)
async def upload_document(
    file: UploadFile = File(...),
    internal_rules: str = Form(None),   # <-- ADD THIS
    db: Session = Depends(get_db)
):
    try:
        # temp paths
        temp_pdf_path = os.path.join(tempfile.gettempdir(), f"{uuid4()}.pdf")

        # save temp PDF
        with open(temp_pdf_path, "wb") as f:
            f.write(await file.read())

        # ---------- 1. Upload raw PDF ----------
        pdf_object_name = document_service.upload_pdf(temp_pdf_path)

        # ---------- 2. Convert PDF → markdown ----------
        parser = Parser(pdf_path=temp_pdf_path, output_dir="/tmp")
        markdown_text = parser.convert_to_markdown(output_dir="/tmp")

        # cleanup temp pdf
        os.remove(temp_pdf_path)

        session_id = str(uuid4())

        # ---------- 3. Save markdown → Postgres ----------
        markdown_id = document_service.save_markdown_pg(
            db=db,
            session_id=session_id,
            markdown=markdown_text
        )

        # ---------- 4. Load markdown from Postgres ----------
        markdown_for_agent = document_service.load_markdown_pg(db, markdown_id)

        # ---------- 5. Initialize Agent ----------
        agent = document_service.initialize_agent(
            markdown_text=markdown_for_agent,
            session_id=session_id,
            engine=engine,
            internal_rules=internal_rules   # <-- PASS THE RULES HERE
        )

        document_service.active_sessions[session_id] = agent
        document_service.set_current_session(session_id)

        return StartSessionResponse(
            session_id=session_id,
            message="Session started successfully. PDF uploaded and markdown stored."
        )

    except Exception as e:
        log.error(f"Upload failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
# ========== Route: Multi-turn Chat with Agent ==========
@router.post("/ask", response_model=AskResponse)
def ask_question(
    user_query: str = Form(...)
):
    """
    Ask the agent a question (multi-turn conversation).
    """
    session_id = document_service.get_current_session()
    
    try:
        if session_id not in document_service.active_sessions:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found."
            )

        agent = document_service.active_sessions[session_id]
        response = agent.run(user_query)

        return AskResponse(
            session_id=session_id,
            result=response["result"],
            task=response["task"]
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Ask failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/history/{session_id}")
def get_history(session_id: str, db: Session = Depends(get_db)):
    # Fetch rows
    rows = (
        db.query(History)
        .filter(History.session_id == session_id)
        .order_by(History.id.asc())
        .all()
    )

    if not rows:
        raise HTTPException(status_code=404, detail="No history found for this session.")

    messages = []

    for row in rows:
        raw = row.message

        # Parse if stored as JSON string
        if isinstance(raw, str):
            raw = json.loads(raw)

        msg_type = raw.get("type", "human")
        data = raw.get("data", {})
        content = data.get("content", "")

        mapped = {
            "role": ROLE_MAP.get(msg_type, "user"),
            "content": content,
        }

        messages.append(Message(**mapped))

    return {
        "session_id": session_id,
        "messages": messages
    }