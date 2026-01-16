# ai/src/agents/qa_automation/v1/api/routes/qa_routes.py
import asyncio

from fastapi import APIRouter, Form, HTTPException, Depends, Query
from functools import partial
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session
from sqlalchemy import text
from uuid import uuid4

from ...api.schemas.qa_agent import (
    HistoryResponse, TalkResponse, 
    ConversationResponse, ConversationListResponse, ChatResponseV2
)
from ...agent.llm_agent import create_qa_agent, run_agent
from ...services.agent import get_chat_history
from ...services.history_service import get_session_history, delete_session_history
from ...services.state_extractor import update_session_state, extract_test_cases, extract_selenium_code, extract_test_results
from ...services.conversation_service import (
    create_conversation, get_conversation, list_conversations, 
    delete_conversation, update_conversation_state, get_conversation_state
)
from ...utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/qa-agent", tags=["QA Agent"])

# In-memory store for agent instances (LEGACY - kept for backward compatibility)
SESSIONS = {}


@router.post("/initialize")
def initialize_session():
    """Initialize a new QA agent session and return the session ID."""
    session_id = str(uuid4())
    log.info(f"[QA_ROUTES] Initializing new session - session_id: {session_id}")
    
    SESSIONS[session_id] = {
        "agent": create_qa_agent(),
        "test_cases": None,  # Stores generated test cases
        "selenium_code": None,  # Stores generated Selenium code
        "test_results": None  # Stores test execution results
    }
    
    log.info(f"[QA_ROUTES] Session ready - session_id: {session_id}")
    return {"session_id": session_id}


@router.post("/talk/{session_id}", response_model=TalkResponse)
async def talk_to_agent(
        session_id: str,
        user_input: str = Form(...),

):
    """Send a message to the QA agent and receive a response."""
    log.info(f"[QA_ROUTES] Talk request - session_id: {session_id}, input_length: {len(user_input)}")
    
    if session_id not in SESSIONS:
        log.warning(f"[QA_ROUTES] Invalid session - session_id: {session_id}")
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Get chat history from database
    chat_history = get_chat_history(session_id)

    # For now, we'll keep it simple - just use the user input

    message_content = user_input

    # Load all previous messages from database
    previous_messages = chat_history.messages

    # Add current user message
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]

    log.debug(f"[QA_ROUTES] Running agent in executor - session_id: {session_id}")
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, all_messages)
    )
    assistant_message = result["messages"][-1].content
    log.info(f"[QA_ROUTES] Agent completed - session_id: {session_id}, response_length: {len(assistant_message)}")

    # Update session state with extracted data
    SESSIONS[session_id] = update_session_state(SESSIONS[session_id], assistant_message)

    # Save user message and AI response to database
    chat_history.add_user_message(user_input)
    chat_history.add_ai_message(assistant_message)

    return TalkResponse(
        session_id=session_id,
        response=assistant_message,
        test_cases=SESSIONS[session_id].get("test_cases"),
        selenium_code=SESSIONS[session_id].get("selenium_code"),
        test_results=SESSIONS[session_id].get("test_results")
    )


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """ Retrieve conversation history for a session """
    log.debug(f"[QA_ROUTES] Getting history - session_id: {session_id}")
    return get_session_history(session_id, db)


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """ Delete conversation history for a session """
    log.info(f"[QA_ROUTES] Deleting history - session_id: {session_id}")
    return delete_session_history(session_id, db)


@router.post("/rerun/{session_id}")
async def rerun_test(session_id: str, payload: dict):
    """Rerun test with modified Selenium code."""
    log.info(f"[QA_ROUTES] Rerun request - session_id: {session_id}")
    
    if session_id not in SESSIONS:
        log.warning(f"[QA_ROUTES] Rerun failed, invalid session - session_id: {session_id}")
        raise HTTPException(status_code=404, detail="Session not found")

    updated_code = payload.get("selenium_code")
    test_cases = payload.get("test_cases") or SESSIONS[session_id].get("test_cases")

    if updated_code is None:
        log.warning(f"[QA_ROUTES] Rerun failed, missing selenium_code - session_id: {session_id}")
        raise HTTPException(status_code=400, detail="Missing selenium_code")

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]

    # Update session state with new code
    SESSIONS[session_id] = update_session_state(
        SESSIONS[session_id],
        test_cases=test_cases,
        selenium_code=updated_code
    )

    # Prepare message to run the updated code
    run_message = HumanMessage(
        content=f"Run this selenium code:\n\n```python\n{updated_code}\n```"
    )

    # Get chat history
    chat_history = get_chat_history(session_id)
    previous_messages = chat_history.messages

    # Run agent with updated code in thread pool to avoid blocking
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, previous_messages + [run_message])
    )
    output_text = result["messages"][-1].content
    log.info(f"[QA_ROUTES] Rerun completed - session_id: {session_id}")

    # Save user request and AI response to database
    chat_history.add_user_message(f"Rerun with modified code:\n```python\n{updated_code}\n```")
    chat_history.add_ai_message(output_text)

    return {
        "session_id": session_id,
        "results": output_text,
        "selenium_code": updated_code,
        "test_cases": test_cases
    }


# ============== V2 ENDPOINTS (Persistent Storage) ==============

@router.post("/v2/chat", response_model=ChatResponseV2)
async def start_chat(
    user_id: str = Form(...),
    message: str = Form(...),
    db: Session = Depends(get_db),
):
    """ Start a new conversation with persistent storage """
    log.info(f"[QA_ROUTES_V2] Starting new conversation - user_id: {user_id}")
    
    # Create conversation in database
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    # Create agent (stateless per request)
    agent = create_qa_agent()
    
    # Get chat history from database
    chat_history = get_chat_history(conversation.id)
    
    # Build messages
    current_message = HumanMessage(content=message)
    all_messages = [current_message]
    
    # Run agent
    log.debug(f"[QA_ROUTES_V2] Running agent - conversation_id: {conversation.id}")
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, all_messages)
    )
    assistant_message = result["messages"][-1].content
    log.info(f"[QA_ROUTES_V2] Agent completed - conversation_id: {conversation.id}")
    
    # Extract state from response
    test_cases = extract_test_cases(assistant_message)
    selenium_code = extract_selenium_code(assistant_message)
    test_results = extract_test_results(assistant_message)
    
    # Persist state to database
    update_conversation_state(
        conversation_id=conversation.id,
        db=db,
        test_cases=test_cases,
        selenium_code=selenium_code,
        test_results=test_results
    )
    
    # Save messages to history
    chat_history.add_user_message(message)
    chat_history.add_ai_message(assistant_message)
    
    return ChatResponseV2(
        conversation_id=conversation.id,
        response=assistant_message,
        test_cases=test_cases,
        selenium_code=selenium_code,
        test_results=test_results
    )


@router.post("/v2/chat/{conversation_id}", response_model=ChatResponseV2)
async def continue_chat(
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    db: Session = Depends(get_db),
):
    """ Continue an existing conversation """
    log.info(f"[QA_ROUTES_V2] Continuing conversation - id: {conversation_id}")
    
    # Verify ownership
    conversation = get_conversation(conversation_id, user_id, db)
    
    # Create agent (stateless per request)
    agent = create_qa_agent()
    
    # Get chat history from database
    chat_history = get_chat_history(conversation.id)
    previous_messages = chat_history.messages
    
    # Build messages
    current_message = HumanMessage(content=message)
    all_messages = previous_messages + [current_message]
    
    # Run agent
    log.debug(f"[QA_ROUTES_V2] Running agent - conversation_id: {conversation_id}")
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, all_messages)
    )
    assistant_message = result["messages"][-1].content
    log.info(f"[QA_ROUTES_V2] Agent completed - conversation_id: {conversation_id}")
    
    # Extract state from response
    test_cases = extract_test_cases(assistant_message)
    selenium_code = extract_selenium_code(assistant_message)
    test_results = extract_test_results(assistant_message)
    
    # Merge with existing state (only update if new values found)
    existing_state = get_conversation_state(conversation)
    update_conversation_state(
        conversation_id=conversation.id,
        db=db,
        test_cases=test_cases if test_cases else existing_state.get("test_cases"),
        selenium_code=selenium_code if selenium_code else existing_state.get("selenium_code"),
        test_results=test_results if test_results else existing_state.get("test_results")
    )
    
    # Refresh to get updated state
    db.refresh(conversation)
    final_state = get_conversation_state(conversation)
    
    # Save messages to history
    chat_history.add_user_message(message)
    chat_history.add_ai_message(assistant_message)
    
    return ChatResponseV2(
        conversation_id=conversation.id,
        response=assistant_message,
        test_cases=final_state.get("test_cases"),
        selenium_code=final_state.get("selenium_code"),
        test_results=final_state.get("test_results")
    )


@router.get("/v2/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """ List conversations for a user with pagination """
    log.info(f"[QA_ROUTES_V2] Listing conversations - user_id: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=conv.id,
                user_id=conv.user_id,
                title=conv.title,
                target_url=conv.target_url,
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
def get_conversation_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """ Get all messages from a conversation """
    log.info(f"[QA_ROUTES_V2] Getting messages - conversation_id: {conversation_id}")
    
    # Verify ownership
    get_conversation(conversation_id, user_id, db)
    
    return get_session_history(conversation_id, db)


@router.delete("/v2/conversations/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """ Delete a conversation and all associated data """
    log.info(f"[QA_ROUTES_V2] Deleting conversation - id: {conversation_id}")
    
    # Delete messages from history table
    delete_messages_query = text(
        "DELETE FROM qa_chat WHERE session_id = :session_id"
    )
    db.execute(delete_messages_query, {"session_id": conversation_id})
    
    # Delete conversation
    delete_conversation(conversation_id, user_id, db)
    
    return None


@router.post("/v2/chat/{conversation_id}/rerun", response_model=ChatResponseV2)
async def rerun_test(
    conversation_id: str,
    user_id: str = Form(...),
    selenium_code: str = Form(...),
    db: Session = Depends(get_db),
):
    """ Rerun test with modified Selenium code (persistent version) """
    log.info(f"[QA_ROUTES_V2] Rerun request - conversation_id: {conversation_id}")
    
    # Verify ownership
    conversation = get_conversation(conversation_id, user_id, db)
    
    # Create agent
    agent = create_qa_agent()
    
    # Get chat history
    chat_history = get_chat_history(conversation.id)
    previous_messages = chat_history.messages
    
    # Prepare message
    run_message = HumanMessage(
        content=f"Run this selenium code:\n\n```python\n{selenium_code}\n```"
    )
    
    # Run agent
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, previous_messages + [run_message])
    )
    assistant_message = result["messages"][-1].content
    log.info(f"[QA_ROUTES_V2] Rerun completed - conversation_id: {conversation_id}")
    
    # Extract and persist results
    test_results = extract_test_results(assistant_message)
    existing_state = get_conversation_state(conversation)
    
    update_conversation_state(
        conversation_id=conversation.id,
        db=db,
        selenium_code=selenium_code,
        test_results=test_results if test_results else existing_state.get("test_results")
    )
    
    # Save messages
    chat_history.add_user_message(f"Rerun with modified code:\n```python\n{selenium_code}\n```")
    chat_history.add_ai_message(assistant_message)
    
    # Get final state
    db.refresh(conversation)
    final_state = get_conversation_state(conversation)
    
    return ChatResponseV2(
        conversation_id=conversation.id,
        response=assistant_message,
        test_cases=final_state.get("test_cases"),
        selenium_code=final_state.get("selenium_code"),
        test_results=final_state.get("test_results")
    )
