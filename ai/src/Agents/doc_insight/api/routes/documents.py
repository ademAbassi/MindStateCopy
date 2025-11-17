import tempfile
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, status, Form
from ai.src.agents.doc_insight.api.schemas.document import (
    DocumentUploadResponse,
    StartSessionResponse,
    AskResponse
)
from ai.src.agents.doc_insight.services.parser import Parser
from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.agents.doc_insight.services.document_service import document_service
import os
from uuid import uuid4
from ai.src.agents.doc_insight.utils.logger import log
from sqlalchemy.orm import Session
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from ai.src.agents.doc_insight.config.settings import settings

router = APIRouter(prefix="/api/documents", tags=["Document Insight Agent"])

if not settings.DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is not set")

engine = create_engine(settings.DATABASE_URL, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db():
    """Provide a transactional scope around a series of operations."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_document(file: UploadFile = File(...)):
    try:
        # Use OS-safe temp directory
        temp_pdf_path = os.path.join(tempfile.gettempdir(), f"{uuid4()}.pdf")
        temp_md_path = os.path.join(tempfile.gettempdir(), f"{uuid4()}.md")

        # Save PDF temporarily
        with open(temp_pdf_path, "wb") as f:
            f.write(await file.read())

        # Convert to markdown
        # markdown_text = Parser.convert_to_markdown(temp_pdf_path)
        parser = Parser(pdf_path=temp_pdf_path, output_dir="/tmp")
        markdown_text = parser.convert_to_markdown(output_dir="/tmp")
        with open(temp_md_path, "w", encoding="utf-8") as f:
            f.write(markdown_text)

        # Store markdown in MinIO
        document_id = document_service.upload_markdown(temp_md_path)

        # Cleanup
        os.remove(temp_pdf_path)
        os.remove(temp_md_path)

        return DocumentUploadResponse(
            document_id=document_id,
            message="Document uploaded and converted successfully."
        )

    except Exception as e:
        log.error(f"Document upload failed: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

# ========== Route: Start Session (Load document + initialize agent) ==========
@router.post("/start-session", response_model=StartSessionResponse)
def start_session(
    document_id: str = Form(...),
    db: Session = Depends(get_db)
):
    """
    Create a conversational session.
    If the document does not exist in MinIO, a new session is created
    with an empty placeholder document.
    """

    session_id = str(uuid4())

    try:
        agent = document_service.initialize_agent(
            document_id=document_id,
            session_id=session_id,
            engine=engine
        )
        # agent.load_context()  # FIX
        msg = "Session started successfully."

    except FileNotFoundError:
        log.warning(f"Document {document_id} not found. Creating empty session.")
        agent = ConversationalDocInsightAgent(
            document_markdown="",
            session_id=session_id,
             engine=engine
        )
        # agent.load_context()  # FIX
        msg = "Document not found. A new session was created with an empty document."

    document_service.active_sessions[session_id] = agent

    return StartSessionResponse(
        session_id=session_id,
        message=msg
    )

# ========== Route: Multi-turn Chat with Agent ==========
@router.post("/ask", response_model=AskResponse)
def ask_question(
    session_id: str = Form(...),
    user_query: str = Form(...),
    db: Session = Depends(get_db)
):
    """
    Ask the agent a question (multi-turn conversation).
    """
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
