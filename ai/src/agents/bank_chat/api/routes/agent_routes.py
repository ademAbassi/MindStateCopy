# ai/src/agents/bank_chat/api/routes/agent_routes.py
from typing import Annotated

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from uuid import uuid4

from langchain_core.messages import HumanMessage

from ...services.agent import create_bank_agent, run_agent, get_chat_history, empty_str_to_none
from ...services.chat_service import process_file_for_chat, build_chat_response
from ...services.history_service import get_session_history, delete_session_history
from ...tools.docx_edit import set_tool_context, clear_tool_context
from ...api.schemas.bank_agent import HistoryResponse
from ...utils.logger import log

from ai.src.data.db import get_db

router = APIRouter(prefix="/api/bank-agent", tags=["Bank Agent"])

# In-memory store for agent instances (LEGACY - will be removed in Phase 4)
SESSIONS = {}


@router.post("/initialize")
def initialize_session():
    """ LEGACY: Initialize a new chat session (will be deprecated) """
    session_id = str(uuid4())
    SESSIONS[session_id] = {"agent": create_bank_agent()}
    log.info(f"[AGENT_ROUTES] Initialized session: {session_id}")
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
        db: Session = Depends(get_db),
):
    """ LEGACY: Talk to agent using session_id (will be deprecated) """
    log.info(f"[AGENT_ROUTES] Talk request for session: {session_id}")
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Set current context for tool access
    set_tool_context(session_id, db)
    
    try:
        # Get chat history from database
        chat_history = get_chat_history(session_id)
        
        # Process file if provided (delegate to service)
        message_content = await process_file_for_chat(file, user_input, session_id, db) if file else user_input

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

        # Build and return appropriate response
        return build_chat_response(session_id, assistant_message, file is not None, db)
    
    finally:
        # Always clear tool context
        clear_tool_context()


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """ Retrieve conversation history for a session """
    log.info(f"[AGENT_ROUTES] Getting history for session: {session_id}")
    return get_session_history(session_id, db)


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """ Delete conversation history for a session """
    log.info(f"[AGENT_ROUTES] Deleting history for session: {session_id}")
    return delete_session_history(session_id, db)
