# ai/src/generic_agents/services/chat_service_v2.py
from fastapi import UploadFile
from sqlalchemy.orm import Session
from langchain_core.messages import SystemMessage

from ..db.models import Conversation
from ..services import file_service
from ..services.agent import create_generic_agent, get_chat_history
from ..utils.logger import log

from ai.src.platform_core.db.models import Agent


async def handle_file_upload_to_conversation(
    file: UploadFile,
    conversation_id: str,
    db: Session
) -> None:
    """
    Handle file upload and add to conversation vector store.

    Args:
        file: Uploaded file from request
        conversation_id: ID of the conversation
        db: Database session
    """
    log.info(f"[CHAT_SERVICE] Processing file upload: {file.filename}")
    
    # Read file content
    await file.seek(0)
    file_content = await file.read()
    
    # Upload to OpenAI
    openai_file_id = file_service.upload_file_bytes_to_openai(
        file_bytes=file_content,
        filename=file.filename
    )
    
    # Add to conversation vector store
    file_service.add_file_to_conversation_vector_store(
        conversation_id=conversation_id,
        openai_file_id=openai_file_id,
        db=db
    )
    
    chat_history = get_chat_history(conversation_id)
    system_message = SystemMessage(
        content=f"[SYSTEM] File '{file.filename}' has been uploaded and is now available for search. "
                f"Use the file_search tool to answer questions about this document."
    )
    chat_history.add_message(system_message)
    
    log.info(f"[CHAT_SERVICE] File uploaded and added to conversation vector store")


def handle_workspace_toggle_sync(
    conversation: Conversation,
    enable_workspace_files: bool,
    db: Session
) -> None:
    """
    Handle workspace files toggle state change and sync if needed.
    
    Args:
        conversation: Conversation object
        enable_workspace_files: New toggle state
        db: Database session
    """
    # Check if toggle just turned ON
    if enable_workspace_files and not conversation.enable_workspace_files:
        log.info(f"[CHAT_SERVICE] Toggle enabled - syncing conversation files to workspace")
        file_service.sync_conversation_files_to_workspace(
            conversation_id=conversation.id,
            db=db
        )
    
    # Update toggle state
    conversation.enable_workspace_files = enable_workspace_files
    db.commit()


async def create_agent_instance(
    agent: Agent,
    model: str,
    conversation_id: str,
    enable_web_search: bool,
    enable_code_interpreter: bool,
    db: Session,
    enable_integrations: bool = True,
    streaming: bool = True,
):
    """
    Create LangChain agent instance with configured tools.
    
    Args:
        agent: Agent database object
        model: LLM model name
        conversation_id: ID of the conversation
        enable_web_search: Enable web search tool
        enable_code_interpreter: Enable code interpreter tool
        db: Database session
        streaming: Enable token streaming
        
    Returns:
        Configured LangChain agent instance
    """
    # Get correct vector store for agent
    vector_store_id = file_service.get_agent_vector_store(conversation_id, db)
    enable_file_search = vector_store_id is not None
    
    log.info(f"[CHAT_SERVICE] Creating agent with tools - Web:{enable_web_search}, Code:{enable_code_interpreter}, Files:{enable_file_search}, Integrations:{enable_integrations}, Streaming:{streaming}")
    
    agent_instance = await create_generic_agent(
        model=model,
        temperature=float(agent.temperature),
        base_prompt=agent.base_prompt,
        enable_web_search=enable_web_search,
        enable_code_interpreter=enable_code_interpreter,
        enable_file_search=enable_file_search,
        enable_integrations=enable_integrations,
        vector_store_id=vector_store_id,
        streaming=streaming,
    )
    
    return agent_instance


async def run_agent_with_history(
    agent_instance,
    conversation_id: str,
    message: str
) -> str:
    """
    Run agent with conversation history and save response.
    
    Args:
        agent_instance: Configured LangChain agent
        conversation_id: ID of the conversation
        message: User message
        
    Returns:
        AI reply message
    """
    # Get chat history
    chat_history = get_chat_history(conversation_id)
    
    # Add user message
    chat_history.add_user_message(message)
    
    # Run agent
    log.info(f"[CHAT_SERVICE] Running agent with message: {message[:50]}...")
    messages = chat_history.messages
    result = await agent_instance.ainvoke({"messages": messages})
    
    # Extract AI response
    ai_reply = result["messages"][-1].content if result.get("messages") else "No response"
    
    # Save AI response to history
    chat_history.add_ai_message(ai_reply)
    
    return ai_reply


async def stream_agent_response(
    agent_instance,
    conversation_id: str,
    message: str
):
    """
    Async generator that streams agent response tokens.
    Saves user message before streaming, AI response after.
    
    Args:
        agent_instance: Configured LangChain agent with streaming=True
        conversation_id: ID of the conversation
        message: User message
        
    Yields:
        Response tokens as strings
    """
    # Get chat history
    chat_history = get_chat_history(conversation_id)
    
    # Add user message BEFORE streaming
    chat_history.add_user_message(message)
    
    log.info(f"[CHAT_SERVICE] Streaming agent response for message: {message[:50]}...")
    messages = chat_history.messages

    # Accumulate full response for DB save
    full_response = ""
    
    # Stream tokens using astream_events
    async for event in agent_instance.astream_events(
        {"messages": messages},
        version="v2"
    ):
        # Look for LLM stream events with token content
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                full_response += chunk.content
                yield chunk.content
    
    # Save AI response to history AFTER streaming completes
    if full_response:
        chat_history.add_ai_message(full_response)
        log.info(f"[CHAT_SERVICE] Stream complete, saved {len(full_response)} chars to history")

