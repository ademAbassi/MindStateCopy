# ai/src/agents/qa_automation/v2/api/routes/qa_routes.py
from fastapi import APIRouter, Form, HTTPException, Depends, Query
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session
from sqlalchemy import text

from ...agent.mcp_agent import cleanup_mcp_session_async, initialize_mcp_session_async, run_agent_v2_async
from ...services.agent_service import get_chat_history_v2
from ...services.state_extractor import extract_test_cases_v2, extract_test_results_v2
from ...services.history_service import get_session_history_v2
from ...services.conversation_service import ( create_conversation, get_conversation, list_conversations,
                                               delete_conversation, update_conversation_state, get_conversation_state )
from ...api.schemas.qa_agent import ConversationResponseV2, ConversationListResponseV2, ChatResponseV2, HistoryResponse

from ...utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/qa-agent-v2", tags=["QA Agent v2"])


# Track live MCP browser connections (not persisted - these are active processes)
_live_mcp_connections = {}


@router.post("/v2/chat", response_model=ChatResponseV2)
async def start_chat(
    user_id: str = Form(...),
    message: str = Form(...),
    db: Session = Depends(get_db),
):
    """ Start a new conversation with persistent storage """
    log.info(f"[QA_ROUTES_V2] Starting new persistent conversation - user_id: {user_id}")
    
    # Create conversation in database
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    try:
        # Initialize MCP session
        agent = await initialize_mcp_session_async(conversation.id)
        _live_mcp_connections[conversation.id] = True
        
        # Get chat history
        chat_history = get_chat_history_v2(conversation.id)
        
        # Build messages
        current_message = HumanMessage(content=message)
        all_messages = [current_message]
        
        # Run agent
        log.debug(f"[QA_ROUTES_V2] Running agent - conversation_id: {conversation.id}")
        result = await run_agent_v2_async(conversation.id, all_messages)
        
        # Extract response
        if isinstance(result, dict) and "messages" in result:
            assistant_message = result["messages"][-1].content
        else:
            assistant_message = str(result)
        
        log.info(f"[QA_ROUTES_V2] Agent completed - conversation_id: {conversation.id}")
        
        # Extract state from response
        test_cases = extract_test_cases_v2(assistant_message)
        test_results = extract_test_results_v2(assistant_message)
        
        # Persist state to database
        update_conversation_state(
            conversation_id=conversation.id,
            db=db,
            test_cases=test_cases,
            test_results=test_results
        )
        
        # Save messages to history
        chat_history.add_user_message(message)
        chat_history.add_ai_message(assistant_message)
        
        return ChatResponseV2(
            conversation_id=conversation.id,
            response=assistant_message,
            test_cases=test_cases,
            test_results=test_results
        )
        
    except Exception as e:
        log.error(f"[QA_ROUTES_V2] Start chat failed - error: {e}")
        # Cleanup on failure
        if conversation.id in _live_mcp_connections:
            try:
                await cleanup_mcp_session_async(conversation.id)
            except:
                pass
            del _live_mcp_connections[conversation.id]
        raise HTTPException(status_code=500, detail=str(e))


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
    
    try:
        # Initialize MCP if not active
        if conversation_id not in _live_mcp_connections:
            await initialize_mcp_session_async(conversation_id)
            _live_mcp_connections[conversation_id] = True
        
        # Get chat history
        chat_history = get_chat_history_v2(conversation.id)
        previous_messages = chat_history.messages
        
        # Build messages
        current_message = HumanMessage(content=message)
        all_messages = previous_messages + [current_message]
        
        # Run agent
        log.debug(f"[QA_ROUTES_V2] Running agent - conversation_id: {conversation_id}")
        result = await run_agent_v2_async(conversation_id, all_messages)
        
        # Extract response
        if isinstance(result, dict) and "messages" in result:
            assistant_message = result["messages"][-1].content
        else:
            assistant_message = str(result)
        
        log.info(f"[QA_ROUTES_V2] Agent completed - conversation_id: {conversation_id}")
        
        # Extract state from response
        test_cases = extract_test_cases_v2(assistant_message)
        test_results = extract_test_results_v2(assistant_message)
        
        # Merge with existing state
        existing_state = get_conversation_state(conversation)
        update_conversation_state(
            conversation_id=conversation.id,
            db=db,
            test_cases=test_cases if test_cases else existing_state.get("test_cases"),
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
            test_results=final_state.get("test_results")
        )
        
    except Exception as e:
        log.error(f"[QA_ROUTES_V2] Continue chat failed - error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/v2/conversations", response_model=ConversationListResponseV2)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """ List conversations for a user with pagination """
    log.info(f"[QA_ROUTES_V2] Listing conversations - user_id: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponseV2(
        conversations=[
            ConversationResponseV2(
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
    
    return get_session_history_v2(conversation_id, db)


@router.delete("/v2/conversations/{conversation_id}", status_code=204)
async def delete_conversation_endpoint(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """ Delete a conversation and all associated data """
    log.info(f"[QA_ROUTES_V2] Deleting conversation - id: {conversation_id}")
    
    # Cleanup MCP session if active
    if conversation_id in _live_mcp_connections:
        try:
            await cleanup_mcp_session_async(conversation_id)
            del _live_mcp_connections[conversation_id]
        except Exception as e:
            log.warning(f"[QA_ROUTES_V2] MCP cleanup failed - error: {e}")
    
    # Delete messages from history table
    delete_messages_query = text(
        "DELETE FROM qa_chat_v2 WHERE session_id = :session_id"
    )
    db.execute(delete_messages_query, {"session_id": conversation_id})
    
    # Delete conversation
    delete_conversation(conversation_id, user_id, db)
    
    return None
