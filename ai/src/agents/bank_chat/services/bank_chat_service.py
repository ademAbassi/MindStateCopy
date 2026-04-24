# ai/src/agents/bank_chat/services/bank_chat_service.py
from fastapi import HTTPException, Depends
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session

from .agent import create_bank_agent, get_chat_history
from .chat_files import upload_file_to_conversation
from .docx_edit_service import extract_docx_text
from ..db.models import BankConversation
from ..utils.logger import log

from ai.src.clients.object.minio_storage import delete_file, MINIO_BUCKET
from ai.src.data.db import get_db
from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session = Depends(get_db)) -> BankConversation:
    """Create a new conversation in the database."""
    conversation = BankConversation(
        user_id=user_id ,
        title=generate_conversation_title(title) if title else None
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    log.info(f"[BANK_CHAT_SERVICE] Created conversation: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> BankConversation:
    """Get conversation with ownership check."""
    conversation:  BankConversation | None = db.get(BankConversation, conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
    
    return conversation


def list_conversations(user_id: str, db: Session = Depends(get_db), limit: int = 50, offset: int = 0):
    """List conversations for a user with pagination."""
    query = db.query(BankConversation).filter(
        BankConversation.user_id == user_id # type: ignore
    )

    total = query.count()
    conversations = query.order_by(
        BankConversation.updated_at.desc()
    ).limit(limit).offset(offset).all()
    
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> int:
    """Delete conversation and associated files."""
    conversation = get_conversation(conversation_id, user_id, db)
    
    # Delete files from MinIO if they exist
    if conversation.uploaded_file_path:
        try:
            delete_file(conversation.uploaded_file_path, bucket_name=MINIO_BUCKET)
            log.info(f"[BANK_CHAT_SERVICE] Deleted uploaded file: {conversation.uploaded_file_path}")
        except Exception as e:
            log.info(f"[BANK_CHAT_SERVICE] Failed to delete uploaded file: {e}")
    
    if conversation.edited_file_path:
        try:
            delete_file(conversation.edited_file_path, bucket_name=MINIO_BUCKET)
            log.info(f"[BANK_CHAT_SERVICE] Deleted edited file: {conversation.edited_file_path}")
        except Exception as e:
            log.info(f"[BANK_CHAT_SERVICE] Failed to delete edited file: {e}")
    
    # Delete conversation record (history deleted via separate call)
    db.delete(conversation)
    db.commit()
    
    log.info(f"[BANK_CHAT_SERVICE] Deleted conversation: {conversation_id}")
    return 1


def run_agent_with_history(
    conversation_id: str,
    message: str,
    file_bytes: bytes = None,
    filename: str = None,
    db: Session = None
) -> str:
    """
    Run agent with full conversation history.
    
    Args:
        conversation_id: Conversation ID (used as session_id for history)
        message: User message
        file_bytes: Optional uploaded file bytes
        filename: Optional uploaded filename
        db: Database session (required if file_bytes provided)
    
    Returns:
        AI response message
    """
    log.info(f"[BANK_CHAT_SERVICE] Running agent for conversation: {conversation_id}")
    
    # Get chat history from database
    chat_history = get_chat_history(conversation_id)
    
    # Build message content
    message_content = message
    
    # Handle file if provided
    if file_bytes and filename and db:
        log.info(f"[BANK_CHAT_SERVICE] Processing file: {filename}")
        # Upload to MinIO
        upload_file_to_conversation(file_bytes, filename, conversation_id, db)
        
        # Extract text for agent context
        doc_text = extract_docx_text(file_bytes)
        message_content = f"{message}\n\n[Document Preview]:\n{doc_text[:1000]}..."
    
    # Load previous messages and add current
    previous_messages = chat_history.messages
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]
    log.info(f"[BANK_CHAT_SERVICE] Invoking agent with {len(all_messages)} messages")
    
    # Create fresh agent and run
    agent = create_bank_agent()
    result = agent.invoke({"messages": all_messages})
    
    # Extract AI response
    ai_message = result["messages"][-1].content if result.get("messages") else "No response"
    log.info(f"[BANK_CHAT_SERVICE] Agent completed, response length: {len(ai_message)} chars")
    
    # Save to history
    if file_bytes and filename:
        file_metadata = {"name": filename, "size": len(file_bytes)}
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)
    chat_history.add_ai_message(ai_message)
    log.info(f"[BANK_CHAT_SERVICE] Saved messages to history")
    
    return ai_message


async def stream_agent_response(
    conversation_id: str,
    message: str,
    user_id: str,  # Added user_id for link generation
    file_bytes: bytes = None,
    filename: str = None,
    db: Session = None
):
    """
    Async generator that streams agent response tokens.
    
    Handles file upload, saves user message before streaming, AI response after.
    
    If the agent creates an edited file, yields a clickable Markdown link at the end:
    [Download Edited File](/api/bank-agent/v2/chat/{conversation_id}/download?user_id={user_id})
    """
    log.info(f"[BANK_CHAT_SERVICE] Streaming agent for conversation: {conversation_id}")
    
    # Get chat history from database
    chat_history = get_chat_history(conversation_id)
    
    # Build message content
    message_content = message
    
    # Handle file if provided
    if file_bytes and filename and db:
        log.info(f"[BANK_CHAT_SERVICE] Processing file for streaming: {filename}")
        upload_file_to_conversation(file_bytes, filename, conversation_id, db)
        doc_text = extract_docx_text(file_bytes)
        message_content = f"{message}\n\n[Document Preview]:\n{doc_text[:1000]}..."
    
    # Load previous messages and add current
    previous_messages = chat_history.messages
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]
    
    # Save user message before streaming
    if file_bytes and filename:
        file_metadata = {"name": filename, "size": len(file_bytes)}
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)
    
    # Create streaming agent (any build-time error surfaces here)
    try:
        agent = create_bank_agent(streaming=True)
    except Exception as e:
        log.error(f"[BANK_CHAT_SERVICE] Failed to build agent: {e}", exc_info=True)
        err_msg = (
            f"\u26a0\ufe0f Le service de chat est momentan\u00e9ment indisponible "
            f"(init LLM). D\u00e9tail technique : {type(e).__name__} \u2014 {e}"
        )
        chat_history.add_ai_message(err_msg)
        yield err_msg
        return

    # Accumulate full response for DB save
    full_response = ""

    # Stream tokens using astream_events — wrap so any LLM/network error
    # surfaces to the UI instead of closing the connection silently.
    try:
        async for event in agent.astream_events(
            {"messages": all_messages},
            version="v2"
        ):
            if event["event"] == "on_chat_model_stream":
                chunk = event["data"].get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    # Anthropic returns content as list of blocks, OpenAI as str
                    if isinstance(chunk.content, list):
                        text = "".join(
                            block.get("text", "") for block in chunk.content if isinstance(block, dict)
                        )
                    else:
                        text = chunk.content

                    if text:
                        full_response += text
                        yield text
    except Exception as e:
        log.error(f"[BANK_CHAT_SERVICE] Streaming error: {e}", exc_info=True)
        err_msg = (
            f"\n\n\u26a0\ufe0f Une erreur est survenue pendant la g\u00e9n\u00e9ration "
            f"de la r\u00e9ponse : {type(e).__name__} \u2014 {e}"
        )
        full_response += err_msg
        yield err_msg

    # If the stream yielded zero tokens, tell the user explicitly rather than hang
    if not full_response.strip():
        hint = (
            "\u26a0\ufe0f Aucune r\u00e9ponse re\u00e7ue du mod\u00e8le. "
            "V\u00e9rifiez LLM_PROVIDER / la cl\u00e9 API correspondante dans le secret Kubernetes."
        )
        log.warning(f"[BANK_CHAT_SERVICE] {hint}")
        full_response = hint
        yield hint

    # Save AI response after streaming completes
    if full_response:
        chat_history.add_ai_message(full_response)
        log.info(f"[BANK_CHAT_SERVICE] Stream complete, saved {len(full_response)} chars")
    
    # Check if an edited file was created by the agent
    if db:
        from .chat_files import get_edited_file
        _, edited_filename = get_edited_file(conversation_id, db)
        
        if edited_filename:
            log.info(f"[BANK_CHAT_SERVICE] Edited file detected: {edited_filename}")
            # Yield special marker for client to trigger download
            yield f"\n\n[FILE_EDITED: {edited_filename}]"


async def stream_agent_response_wrapper(
    conversation_id: str,
    message: str,
    user_id: str,
    file_bytes: bytes = None,
    filename: str = None,
    db: Session = None
):
    """
    Wrapper to handle context management for streaming.
    Ensures context is set BEFORE generator starts and cleared AFTER it ends.
    """
    from ..tools.docx_edit import set_tool_context, clear_tool_context
    
    # Set context for this streaming session
    set_tool_context(conversation_id, db)
    
    try:
        async for chunk in stream_agent_response(
            conversation_id, message, user_id, file_bytes, filename, db
        ):
            yield chunk
    finally:
        # Clear context when stream ends or fails
        clear_tool_context()


