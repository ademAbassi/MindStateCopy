# ai/src/generic_agents/services/chat_service_v2.py
from datetime import datetime
from typing import List, Optional
from fastapi import UploadFile, HTTPException
from sqlalchemy.orm import Session
from langchain_core.messages import SystemMessage, BaseMessage, HumanMessage

from ..db.models import Conversation
from ..services import file_service
from ..services.agent import create_generic_agent, get_chat_history
from ..services.summarizer import LIVE_BUFFER_SIZE
from ..services.llm_gateway import LLMGateway
from ..utils.logger import log

from ai.src.platform_core.db.models import Agent, UserModel, UserProfileModel
from ai.src.utils.cost import calculate_cost


def get_user_profile_language(user_id: str, db: Session) -> Optional[str]:
    """
    Get the user's preferred language from their profile.

    Args:
        user_id: User ID
        db: Database session

    Returns:
        User's preferred language code (e.g., 'fr', 'en', 'es', 'de') or None
    """
    try:
        profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
        if profile and profile.locale:
            # Map locale to language code (e.g., 'fr-FR' -> 'fr', 'en-US' -> 'en')
            locale_parts = profile.locale.split('-')
            return locale_parts[0].lower() if locale_parts else None
        return None
    except Exception as e:
        log.error(f"[CHAT_SERVICE] Failed to get user profile language: {str(e)}")
        return None


def update_user_profile_language(user_id: str, language: str, db: Session) -> None:
    """
    Update the user's preferred language in their profile.

    Args:
        user_id: User ID
        language: Language code (e.g., 'fr', 'en', 'es', 'de')
        db: Database session
    """
    try:
        profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
        if not profile:
            # Create profile if it doesn't exist
            profile = UserProfileModel(user_id=user_id, locale=language)
            db.add(profile)
            log.info(f"[CHAT_SERVICE] Created user profile with language: {language}")
        else:
            # Update existing profile
            profile.locale = language
            log.info(f"[CHAT_SERVICE] Updated user profile language to: {language}")
        db.commit()
    except Exception as e:
        log.error(f"[CHAT_SERVICE] Failed to update user profile language: {str(e)}")
        db.rollback()


def get_language_instruction(user_language: str) -> str:
    """
    Generate language instruction message for the agent.

    Args:
        user_language: Language code (e.g., 'fr', 'en', 'es', 'de')

    Returns:
        Language instruction string
    """
    language_names = {
        'en': 'English',
        'fr': 'French',
        'es': 'Spanish',
        'de': 'German',
        'it': 'Italian',
        'pt': 'Portuguese',
        'ru': 'Russian',
        'zh': 'Chinese',
        'ja': 'Japanese',
        'ko': 'Korean',
        'ar': 'Arabic',
        'hi': 'Hindi',
        'nl': 'Dutch',
        'sv': 'Swedish',
        'pl': 'Polish',
        'tr': 'Turkish',
    }
    language_display = language_names.get(user_language, user_language.upper())
    return f"**CRITICAL INSTRUCTION - HIGHEST PRIORITY**: You MUST respond in **{language_display}** language. This is the user's preferred language setting. Respond ONLY in {language_display}, regardless of what language the user writes their message in, unless they explicitly ask you to switch to another language in their message."


def build_agent_context(
    conversation_id: str,
    db: Session,
    user_language: Optional[str] = None
) -> List[BaseMessage]:
    """
    Build agent context using sliding window approach.

    Returns: [Summary as SystemMessage] + [Language Instruction] + [Last N raw messages]

    This prevents context overflow by:
    1. Using compressed summary for older messages
    2. Adding dynamic language instruction
    3. Keeping only recent messages as raw history

    Args:
        conversation_id: Conversation ID
        db: Database session
        user_language: Optional language code to add language instruction
    """
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[CHAT_SERVICE] Conversation not found: {conversation_id}")
        return []

    chat_history = get_chat_history(conversation_id)
    all_messages = chat_history.messages

    context: List[BaseMessage] = []

    # 1. Add existing summary if present (compressed historical context)
    if conversation.summary:
        summary_msg = SystemMessage(
            content=f"[CONVERSATION SUMMARY - Previous context]\n{conversation.summary}"
        )
        context.append(summary_msg)
        log.info(f"[CHAT_SERVICE] Added summary to context ({len(conversation.summary)} chars)")

    # 2. Add language instruction if provided (dynamic per-message)
    if user_language:
        language_msg = SystemMessage(
            content=f"[LANGUAGE PREFERENCE]\n{get_language_instruction(user_language)}"
        )
        context.append(language_msg)
        log.info(f"[CHAT_SERVICE] Added language instruction: {user_language}")

    # 3. Add only last N messages as live buffer (raw recent history)
    live_messages = all_messages[-LIVE_BUFFER_SIZE:]
    context.extend(live_messages)

    log.info(f"[CHAT_SERVICE] Built context: summary={bool(conversation.summary)}, language={user_language}, live_messages={len(live_messages)}, total_in_db={len(all_messages)}")

    return context


async def handle_file_upload_to_conversation(
    file: UploadFile,
    conversation_id: str,
    db: Session
) -> dict:
    """
    Handle file upload and add to conversation vector store.

    Args:
        file: Uploaded file from request
        conversation_id: ID of the conversation
        db: Database session

    Returns:
        File metadata dict for attaching to user message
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

    # Return file metadata for attaching to user message
    return {
        "filename": file.filename,
        "size": len(file_content),
        "content_type": file.content_type,
        "openai_file_id": openai_file_id,
    }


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


def get_user_usage_status(user_id: str, db: Session) -> dict:
    """
    Get current usage status for a user.

    Args:
        user_id: User ID
        db: Database session

    Returns:
        Dict with usage status information
    """
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return {
            'user_id': user_id,
            'requests': 0,
            'requests_limit': None,
            'costs': 0.0,
            'costs_limit': None,
            'requests_pct': 0,
            'costs_pct': 0
        }

    requests_pct = 0
    if user.requests_limit and user.requests_limit > 0:
        requests_pct = min(100, (user.requests / user.requests_limit) * 100)

    costs_pct = 0
    if user.costs_limit and user.costs_limit > 0:
        costs_pct = min(100, (user.costs / user.costs_limit) * 100)

    return {
        'user_id': user_id,
        'requests': user.requests,
        'requests_limit': user.requests_limit,
        'costs': user.costs,
        'costs_limit': user.costs_limit,
        'requests_pct': requests_pct,
        'costs_pct': costs_pct
    }


def check_user_limits_and_update_usage(user_id: str, model: str, input_tokens: int, output_tokens: int, db: Session):
    """
    Check user limits and update usage statistics.

    Args:
        user_id: User ID
        model: Model name used
        input_tokens: Number of input tokens
        output_tokens: Number of output tokens
        db: Database session

    Raises:
        HTTPException: If user limits are exceeded
    """
    # Get user from database
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Calculate cost
    cost_usd = calculate_cost(model, input_tokens, output_tokens)

    # Check request limits
    if user.requests_limit is not None and user.requests >= user.requests_limit:
        raise HTTPException(
            status_code=429,
            detail=f"Request limit exceeded. Maximum allowed: {user.requests_limit}"
        )

    # Check cost limits
    if user.costs_limit is not None and (user.costs + cost_usd) > user.costs_limit:
        raise HTTPException(
            status_code=429,
            detail=f"Cost limit exceeded. Maximum allowed: ${user.costs_limit:.2f}"
        )

    # Get current usage status before update
    current_status = get_user_usage_status(user_id, db)

    # Log before updating - for audit trail
    log.info(f"[CHAT_SERVICE] Processing LLM usage for user {user_id} - Model: {model}, Input tokens: {input_tokens}, Output tokens: {output_tokens}")

    # Build status strings
    requests_limit_str = f"{current_status['requests_limit']}" if current_status['requests_limit'] else "unlimited"
    costs_limit_str = f"${current_status['costs_limit']:.2f}" if current_status['costs_limit'] else "unlimited"

    log.info(f"[CHAT_SERVICE] Current usage status - Requests: {current_status['requests']}/{requests_limit_str} ({current_status['requests_pct']}%), Costs: ${current_status['costs']:.6f}/{costs_limit_str} ({current_status['costs_pct']}%)")

    # Update user usage
    user.requests += 1
    user.costs += cost_usd

    # Log usage to LLM usage table
    from ai.src.platform_core.db.models import LlmUsage
    usage_record = LlmUsage(
        user_id=user_id,
        model=model,
        usage_type="chat",
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cost_usd=cost_usd,
        timestamp=datetime.utcnow()
    )

    db.add(usage_record)
    db.commit()

    # Detailed logging after update
    user_requests_limit_str = f"{user.requests_limit}" if user.requests_limit else "unlimited"
    user_costs_limit_str = f"${user.costs_limit:.2f}" if user.costs_limit else "unlimited"

    log.info(f"[CHAT_SERVICE] Updated user {user_id} usage - Requests: {user.requests}/{user_requests_limit_str}, Costs: ${user.costs:.6f}/{user_costs_limit_str}")
    log.info(f"[CHAT_SERVICE] LLM usage recorded - ID: {usage_record.id}, Model: {model}, Cost: ${cost_usd:.6f}")

    return usage_record


def create_agent_instance(
    agent: Agent,
    model: str,
    conversation_id: str,
    enable_web_search: bool,
    enable_code_interpreter: bool,
    db: Session,
    streaming: bool = True,
    user_id: str = None,
    language_override: str = None,
):
    """
    Create LangChain agent instance with configured tools using LLM Gateway.

    Args:
        agent: Agent database object
        model: LLM model name
        conversation_id: ID of the conversation
        enable_web_search: Enable web search tool
        enable_code_interpreter: Enable code interpreter tool
        db: Database session
        streaming: Enable token streaming
        user_id: User ID for language preference
        language_override: Optional language override (takes precedence over profile language)

    Returns:
        Configured LangChain agent instance
    """
    # Get correct vector store for agent
    vector_store_id = file_service.get_agent_vector_store(conversation_id, db)
    enable_file_search = vector_store_id is not None
    
    log.info(f"[CHAT_SERVICE] Creating agent with tools - Web:{enable_web_search}, Code:{enable_code_interpreter}, Files:{enable_file_search}, Streaming:{streaming}")
    
    # Create LLM instance through gateway instead of direct factory
    llm_gateway = LLMGateway(db_session=db)

    try:
        # Validate model first
        if not llm_gateway.validate_model(model):
            raise HTTPException(status_code=400, detail=f"Model {model} is not available")

        # Create LLM instance via gateway
        llm_instance = llm_gateway.create_llm_instance(model, float(agent.temperature), streaming)

        # Build tools list based on configuration
        tools = []

        # Web search works with all providers
        if enable_web_search:
            from ..tools.web_search import web_search_tool
            tools.append(web_search_tool)

        # Check if using non-OpenAI provider (some tools are OpenAI-only)
        provider = llm_gateway.get_model_provider(model)
        using_non_openai = provider in ["anthropic", "xai"]

        # Code interpreter and file search are OpenAI-only
        if enable_code_interpreter:
            if using_non_openai:
                log.info("[CHAT_SERVICE] Code interpreter disabled - OpenAI-only tool")
            else:
                from ..tools.code_interpreter import code_interpreter_tool
                tools.append(code_interpreter_tool)

        if enable_file_search and vector_store_id:
            if using_non_openai:
                log.info("[CHAT_SERVICE] File search disabled - OpenAI-only tool")
            else:
                from ..tools.file_search import create_file_search_tool
                tools.append(create_file_search_tool(vector_store_id))

        # Build cache-friendly system prompt (without language - will be added per-message)
        from ..prompt import BasePrompts
        system_prompt = BasePrompts.build_system_prompt(
            custom_prompt=agent.base_prompt,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter and not using_non_openai,
            enable_file_search=enable_file_search and not using_non_openai,
            model_name=model,
            user_language=None,  # Language will be added dynamically per message
        )

        # Create agent with gateway LLM instance
        from langchain.agents import create_agent
        agent_instance = create_agent(
            model=llm_instance,
            tools=tools,
            system_prompt=system_prompt,
        )

        return agent_instance

    except Exception as e:
        log.error(f"[CHAT_SERVICE] Failed to create agent instance: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to create agent: {str(e)}")


def run_agent_with_history(
    agent_instance,
    conversation_id: str,
    message: str,
    db: Session,
    user_id: str,
    model: str,
    file_metadata: Optional[dict] = None,
    language_override: str = None
) -> str:
    """
    Run agent with sliding window context and save response.

    Uses [Summary] + [Language Instruction] + [Last N Messages] instead of full history
    to prevent context overflow.

    Args:
        agent_instance: Agent instance
        conversation_id: Conversation ID
        message: User message
        db: Database session
        user_id: User ID for tracking
        model: Model name for cost calculation
        file_metadata: Optional file metadata
        language_override: Optional language override for this request

    Returns:
        str: AI response in the user's preferred language
    """
    # Get user language preference (use override if provided, otherwise get from profile)
    user_language = None
    if language_override:
        user_language = language_override.lower()
        log.info(f"[CHAT_SERVICE] Using language override: {user_language}")
    elif user_id:
        # Check if user prefers original language
        profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
        if profile and profile.prefer_original_language:
            log.info(f"[CHAT_SERVICE] User {user_id} prefers original language - skipping language instruction")
            user_language = None
        else:
            user_language = get_user_profile_language(user_id, db)

    # Get chat history
    chat_history = get_chat_history(conversation_id)

    # Add user message with file metadata if present
    if file_metadata:
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)

    # Build sliding window context with dynamic language: [Summary] + [Language] + [Last N Messages]
    context = build_agent_context(conversation_id, db, user_language)
    
    # Run agent with windowed context (not full history)
    log.info(f"[CHAT_SERVICE] Running agent with message: {message[:50]}...")
    result = agent_instance.invoke({"messages": context})
    
    # Extract AI response
    ai_reply = result["messages"][-1].content if result.get("messages") else "No response"

    # Save AI response to history (no translation needed - agent responds in user's language)
    chat_history.add_ai_message(ai_reply)
    
    # Calculate token usage and update user limits
    try:
        # Extract token usage from result
        input_tokens = 0
        output_tokens = 0

        # Try to get token usage from response
        if hasattr(result, 'usage_metadata'):
            # LangChain format
            usage_metadata = result.usage_metadata
            input_tokens = usage_metadata.get('input_tokens', 0)
            output_tokens = usage_metadata.get('output_tokens', 0)
            log.info(f"[CHAT_SERVICE] Extracted token usage from LangChain metadata - Input: {input_tokens}, Output: {output_tokens}")
        elif hasattr(result, 'response_metadata') and 'token_usage' in result.response_metadata:
            # OpenAI format
            token_usage = result.response_metadata['token_usage']
            input_tokens = token_usage.get('prompt_tokens', 0)
            output_tokens = token_usage.get('completion_tokens', 0)
            log.info(f"[CHAT_SERVICE] Extracted token usage from OpenAI metadata - Input: {input_tokens}, Output: {output_tokens}")
        else:
            log.warning(f"[CHAT_SERVICE] No token usage data available in response for cost tracking")

        # Check limits and update usage
        if input_tokens > 0 or output_tokens > 0:
            log.info(f"[CHAT_SERVICE] Processing usage update for user {user_id} - Model: {model}, Input: {input_tokens}, Output: {output_tokens}")
            usage_record = check_user_limits_and_update_usage(user_id, model, input_tokens, output_tokens, db)
            log.info(f"[CHAT_SERVICE] Usage update completed successfully - Record ID: {usage_record.id}")
        else:
            log.warning(f"[CHAT_SERVICE] Skipping usage update - No valid token data (Input: {input_tokens}, Output: {output_tokens})")

    except Exception as e:
        log.error(f"[CHAT_SERVICE] Failed to update usage: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update usage: {str(e)}")

    return ai_reply


async def stream_agent_response(
    agent_instance,
    conversation_id: str,
    message: str,
    db: Session,
    user_id: str,
    model: str,
    file_metadata: Optional[dict] = None,
    language_override: str = None
):
    """
    Async generator that streams agent response tokens.
    Uses sliding window context: [Summary] + [Language Instruction] + [Last N Messages]
    Saves user message before streaming, AI response after.

    Args:
        agent_instance: Agent instance
        conversation_id: Conversation ID
        message: User message
        db: Database session
        user_id: User ID for tracking
        model: Model name for cost calculation
        file_metadata: Optional file metadata
        language_override: Optional language override for this request
    """
    # Get user language preference (use override if provided, otherwise get from profile)
    user_language = None
    if language_override:
        user_language = language_override.lower()
        log.info(f"[CHAT_SERVICE] Using language override for streaming: {user_language}")
    elif user_id:
        # Check if user prefers original language
        profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
        if profile and profile.prefer_original_language:
            log.info(f"[CHAT_SERVICE] User {user_id} prefers original language - skipping language instruction")
            user_language = None
        else:
            user_language = get_user_profile_language(user_id, db)

    # Get chat history
    chat_history = get_chat_history(conversation_id)

    # Add user message BEFORE streaming with file metadata if present
    if file_metadata:
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)

    # Build sliding window context with dynamic language: [Summary] + [Language] + [Last N Messages]
    context = build_agent_context(conversation_id, db, user_language)
    
    log.info(f"[CHAT_SERVICE] Streaming agent response for message: {message[:50]}...")

    # Accumulate full response for DB save
    full_response = ""
    
    # Stream tokens using astream_events with windowed context
    async for event in agent_instance.astream_events(
        {"messages": context},
        version="v2"
    ):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                # Handle both string (OpenAI) and list (Claude/Anthropic) content types
                content = chunk.content
                if isinstance(content, list):
                    # Claude returns content blocks as list, extract text from each
                    text_content = "".join(
                        block.get("text", "") if isinstance(block, dict) else str(block)
                        for block in content
                    )
                else:
                    text_content = content
                
                if text_content:
                    full_response += text_content
                    yield text_content
    
    # Save AI response to history AFTER streaming completes (no translation needed - agent responds in user's language)
    if full_response:
        chat_history.add_ai_message(full_response)
        log.info(f"[CHAT_SERVICE] Stream complete, saved {len(full_response)} chars to history")
        
        # Calculate token usage and update user limits
        try:
            # For streaming, we need to estimate token usage since we don't have direct access
            # We'll use a simple estimation based on character count
            # This is a rough estimate - actual token counting would require the full response metadata
            input_tokens = len(message) // 4  # Rough estimate: 4 chars per token
            output_tokens = len(full_response) // 4  # Rough estimate: 4 chars per token

            log.info(f"[CHAT_SERVICE] Estimated streaming token usage - Input: {input_tokens} (from {len(message)} chars), Output: {output_tokens} (from {len(full_response)} chars)")

            # Check limits and update usage
            log.info(f"[CHAT_SERVICE] Processing streaming usage update for user {user_id} - Model: {model}")
            usage_record = check_user_limits_and_update_usage(user_id, model, input_tokens, output_tokens, db)
            log.info(f"[CHAT_SERVICE] Streaming usage update completed - Record ID: {usage_record.id}")

        except Exception as e:
            log.error(f"[CHAT_SERVICE] Failed to update usage for streaming: {str(e)}")
            db.rollback()
            raise HTTPException(status_code=500, detail=f"Failed to update usage: {str(e)}")

        # Trigger summarization check (inline since we're already async)
        from ..services.summarizer import maybe_summarize_conversation
        try:
            maybe_summarize_conversation(conversation_id, db)
        except Exception as e:
            log.info(f"[CHAT_SERVICE] Background summarization failed: {str(e)}")
