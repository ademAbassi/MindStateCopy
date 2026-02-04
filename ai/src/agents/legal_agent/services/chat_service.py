# ai/src/agents/legal_agent/services/chat_service.py
import json
import re
from fastapi import HTTPException
from sqlalchemy.orm import Session
from typing import Tuple, List
from langchain_core.messages import HumanMessage

from .agent import create_legal_agent, run_agent_with_db, get_chat_history, build_stage_prompt
from .state_store import get_state
from ..db.models import LegalConversation
from ..utils.logger import log

from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session) -> LegalConversation:
    """Create a new conversation in the database."""
    conversation = LegalConversation(
        user_id=user_id,
        title=generate_conversation_title(title) if title else None
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    log.info(f"[CHAT_SERVICE] Created conversation: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session) -> LegalConversation:
    """Get conversation with ownership check."""
    conversation: LegalConversation | None = db.get(LegalConversation, conversation_id)
    
    if not conversation:
        log.warning(f"[CHAT_SERVICE] Conversation not found: {conversation_id}")
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if conversation.user_id != user_id:
        log.warning(f"[CHAT_SERVICE] Unauthorized access attempt: {conversation_id} by {user_id}")
        raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
    
    return conversation


def list_conversations(
    user_id: str,
    db: Session,
    limit: int = 50,
    offset: int = 0
) -> Tuple[List[LegalConversation], int]:
    """List conversations for a user with pagination."""
    query = db.query(LegalConversation).filter(
        LegalConversation.user_id == user_id  # type: ignore
    )

    total = query.count()
    conversations = query.order_by(
        LegalConversation.updated_at.desc()
    ).limit(limit).offset(offset).all()
    
    log.info(f"[CHAT_SERVICE] Listed {len(conversations)} conversations for user: {user_id}")
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session) -> None:
    """Delete conversation record."""
    conversation = get_conversation(conversation_id, user_id, db)
    
    db.delete(conversation)
    db.commit()
    
    log.info(f"[CHAT_SERVICE] Deleted conversation: {conversation_id}")


async def run_agent_with_history(
    conversation_id: str,
    message: str,
    db: Session
) -> dict:
    """
    Run agent with full conversation history.
    
    Args:
        conversation_id: Conversation ID (used as session_id for history)
        message: User message
        db: Database session
    
    Returns:
        Dict with response, conversation_id, stage, and optional filename
    """
    log.info(f"[CHAT_SERVICE] Running agent for conversation: {conversation_id}")
    
    # Create fresh agent
    agent = create_legal_agent()
    
    # Run with database-backed state
    result = await run_agent_with_db(
        agent=agent,
        user_input=message,
        conversation_id=conversation_id,
        db=db
    )
    
    log.info(f"[CHAT_SERVICE] Agent completed for conversation: {conversation_id}")
    return result


async def stream_agent_response(
    conversation_id: str,
    message: str,
    db: Session
):
    """
    Async generator that streams agent response with line-buffered marker filtering.
    
    This function:
    1. Accumulates tokens into lines
    2. Filters out technical markers/labels before streaming to user
    3. Detects workflow markers in the full accumulated response
    4. Triggers workflow transitions after streaming completes
    5. Auto-executes subsequent stages if needed
    
    At the end of streaming, yields a [[FINAL]] metadata chunk with:
    - filename: extracted from save_legal_document tool (if called)
    - conversation_id: for frontend reference
    - status: "completed"
    """
    from .agent_executor import AgentExecutor
    from ..workflow import WorkflowManager
    
    log.info(f"[CHAT_SERVICE] Streaming agent for conversation: {conversation_id}")
    
    # Get chat history and state
    chat_history = get_chat_history(conversation_id)
    state = get_state(conversation_id, db)
    
    # Build stage prompt
    stage_prompt = build_stage_prompt(state)
    
    # Load messages
    base_messages = chat_history.messages.copy()
    
    # Add stage context and user message
    messages = base_messages.copy()
    if stage_prompt:
        from langchain_core.messages import SystemMessage
        messages.append(SystemMessage(content=stage_prompt))
    messages.append(HumanMessage(content=message))
    
    # Save user message before streaming
    chat_history.add_user_message(message)
    
    # Create streaming agent
    agent = create_legal_agent(streaming=True)
    
    # Accumulate full response and track metadata
    full_response = ""
    extracted_filename = None
    
    # Line buffer for filtering markers
    line_buffer = ""
    
    # Define technical markers and labels to filter
    technical_patterns = [
        "DOCUMENT_TYPE:",
        "DOCUMENT_DETAILS:",
        "LEGAL_CONTEXT:",
        "DRAFT_CONTENT:",
        "READY_FOR_WEBSEARCH",
        "READY_TO_DRAFT",
        "DRAFT_READY",
        "APPROVED"
    ]
    
    def is_technical_line(line: str) -> bool:
        """Check if a line contains technical markers/labels"""
        line_stripped = line.strip()
        if not line_stripped:
            return False
        
        for pattern in technical_patterns:
            if pattern in line_stripped:
                return True
        return False
    
    # Stream tokens and capture tool events
    async for event in agent.astream_events(
        {"messages": messages},
        version="v2"
    ):
        # Stream text chunks to frontend (line-buffered and filtered)
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                full_response += chunk.content
                line_buffer += chunk.content
                
                # Check if we have complete lines to process
                while "\n" in line_buffer:
                    line, line_buffer = line_buffer.split("\n", 1)
                    
                    # Check if this line is technical (should be hidden)
                    if is_technical_line(line):
                        # Don't yield to user, but keep in full_response (already added)
                        log.debug(f"[CHAT_SERVICE] Filtered technical line: {line[:50]}...")
                    else:
                        # Yield clean line to user
                        if line or line_buffer:  # Preserve newlines for non-empty content
                            yield line + "\n"
        
        # Capture filename from save_legal_document tool result
        elif event["event"] == "on_tool_end":
            tool_name = event.get("name", "")
            if tool_name == "save_legal_document":
                tool_output = event["data"].get("output", "")
                # tool_output might be a ToolMessage object or string
                if hasattr(tool_output, "content"):
                    tool_output = tool_output.content
                elif not isinstance(tool_output, str):
                    tool_output = str(tool_output)
                # Extract filename from: "Document 'filename.docx' saved successfully!"
                match = re.search(r"Document\s*['\"]([^'\"]+\.docx)['\"]", tool_output, re.IGNORECASE)
                if match:
                    extracted_filename = match.group(1)
                    log.info(f"[CHAT_SERVICE] Captured filename from tool: {extracted_filename}")
    
    # Flush any remaining buffer (handle case where last line has no newline)
    if line_buffer.strip():
        if not is_technical_line(line_buffer):
            yield line_buffer
    
    # After streaming completes, handle workflow transitions
    detected_marker = WorkflowManager.detect_marker(full_response)
    
    if detected_marker:
        log.info(f"[CHAT_SERVICE] Detected marker after streaming: {detected_marker.value}")
        
        # Initialize executor to handle transitions
        executor = AgentExecutor(agent, conversation_id, db)
        
        # Handle the transition (this may trigger auto-execution)
        final_output = await executor.handle_transition(
            detected_marker,
            full_response,
            state,
            base_messages,
            build_stage_prompt
        )
        
        # Clean the final output and save it
        cleaned_output = AgentExecutor.clean_markers_from_output(final_output)
        
        # Save the full response (with markers for state extraction)
        chat_history.add_ai_message(full_response)
        
        # Extract filename from final output if present
        if not extracted_filename:
            match = re.search(r"Document\s*['\"]([^'\"]+\.docx)['\"]", final_output, re.IGNORECASE)
            if match:
                extracted_filename = match.group(1)
        
        log.info(f"[CHAT_SERVICE] Workflow transition complete")
    else:
        # No transition, just save the response
        chat_history.add_ai_message(full_response)
        log.info(f"[CHAT_SERVICE] Stream complete, saved {len(full_response)} chars")
    
    # Yield final metadata chunk
    final_metadata = {
        "filename": extracted_filename,
        "conversation_id": conversation_id,
        "status": "completed"
    }
    yield "\n\n[[FINAL]]" + json.dumps(final_metadata)
    log.info(f"[CHAT_SERVICE] Sent final metadata: {final_metadata}")
