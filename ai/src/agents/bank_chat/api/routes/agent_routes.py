# ai/src/agents/bank_chat/api/routes/agent_routes.py
from typing import Annotated, Any
import json
import logging

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from fastapi.responses import Response
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from uuid import uuid4
import base64

from langchain_core.messages import HumanMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from ai.src.agents.bank_chat.services.docx_edit_service import extract_docx_text
from ai.src.agents.bank_chat.services.session_context import SessionContext
from ai.src.agents.bank_chat.tools.docx_edit import set_current_session_id
from ai.src.agents.bank_chat.api.schemas.bank_agent import HistoryResponse, Message
from ai.src.data.db import engine, get_db

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/bank-agent", tags=["Bank Agent"])

# In-memory store for agent instances
SESSIONS = {}

# Role mapping for message types
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system"
}


def get_chat_history(session_id: str) -> SQLChatMessageHistory:
    """Get or create chat history for a session from database."""
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="bank_chat"
    )


# Helper function to convert empty string to None (Swagger sends "" for empty file)
def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v


@router.post("/initialize")
def initialize_session():
    session_id = str(uuid4())

    SESSIONS[session_id] = {
        "agent": create_bank_agent()
    }

    return {"session_id": session_id}


@router.post("/talk/{session_id}")
async def talk_to_agent(
        session_id: str,
        user_input: str = Form(...),
        file: Annotated[
            UploadFile | SkipJsonSchema[None],
            File(description="Optional document to upload"),
            BeforeValidator(empty_str_to_none),
        ] = None,
):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Set current session for tool access
    set_current_session_id(session_id)
    
    # Get chat history from database
    chat_history = get_chat_history(session_id)
    
    # Prepare the message content
    message_content = user_input

    if file is not None:
        file_bytes = await file.read()
        file_b64 = base64.b64encode(file_bytes).decode("utf-8")
        
        # Store file in session context for tools to access
        SessionContext.set_file(session_id, file_b64)
        
        # Extract text for agent context
        doc_text = extract_docx_text(file_bytes)

        # Enhance message with document context
        message_content = f"{user_input}\n\n[Document Preview]:\n{doc_text[:1000]}..."

    # Load all previous messages from database
    previous_messages = chat_history.messages
    
    # Add current user message
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]
    
    # Run agent with full conversation history
    result = run_agent(agent, all_messages)
    assistant_message = result["messages"][-1].content

    # Save user message and AI response to database
    chat_history.add_user_message(user_input)
    chat_history.add_ai_message(assistant_message)

    # Check if an edited file was created by the tool
    edited_file_b64 = SessionContext.get(session_id, "edited_file_base64")
    
    if edited_file_b64:
        # Clear the edited file from session after retrieving
        SessionContext.set(session_id, "edited_file_base64", None)
        
        # Return edited file as downloadable response
        edited_bytes = base64.b64decode(edited_file_b64)
        return Response(
            content=edited_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={
                "Content-Disposition": "attachment; filename=edited_document.docx",
                "X-Agent-Response": assistant_message
            }
        )
    
    # Standard JSON response (no file editing occurred)
    return {
        "response": assistant_message,
        "file_received": file is not None,
    }


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """ Retrieve conversation history for a session """
    try:
        from ai.src.agents.bank_chat.db.models import BankChatHistory
        
        # Fetch rows from bank_chat table
        rows = (
            db.query(BankChatHistory)
            .filter(BankChatHistory.session_id == session_id)
            .order_by(BankChatHistory.id.asc())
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

        log.info(f"Retrieved {len(messages)} messages for session: {session_id}")
        
        return HistoryResponse(
            session_id=session_id,
            messages=messages
        )

    except HTTPException:
        raise
    except Exception as e:
        log.exception(f"Failed to retrieve history: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """ Delete conversation history for a session """
    try:
        from ai.src.agents.bank_chat.db.models import BankChatHistory
        
        # Delete all messages for this session
        deleted_count = (
            db.query(BankChatHistory)
            .filter(BankChatHistory.session_id == session_id)
            .delete()
        )
        
        db.commit()
        
        if deleted_count == 0:
            raise HTTPException(status_code=404, detail="No history found for this session.")
        
        log.info(f"Deleted {deleted_count} messages for session: {session_id}")
        
        return {
            "message": "History deleted successfully",
            "session_id": session_id,
            "deleted_count": deleted_count
        }
    
    except HTTPException:
        raise
    except Exception as e:
        log.exception(f"Failed to delete history: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
