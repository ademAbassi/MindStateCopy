# ai/src/agents/legal_agent/services/agent.py
import os
import re

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory
from sqlalchemy.orm import Session
from typing import Dict, Any

from .agent_executor import AgentExecutor
from .state_store import get_state, ConversationState
from ..prompts import LegalPrompts
from ..tools.document_generator import save_legal_document_tool
from ..tools.web_search import web_search_tool
from ..workflow import WorkflowStage
from ..utils.logger import log

from ai.src.data.db import engine


load_dotenv()

OPENAI_API_KEY_LEGAL_AGENT = os.getenv("OPENAI_API_KEY_LEGAL_AGENT")


def create_legal_agent(streaming: bool = False):
    """Create a fresh legal agent instance (no caching)."""
    log.info(f"[AGENT] Creating legal agent with LLM and tools, streaming={streaming}")

    # Initialize LLM
    llm = ChatOpenAI(
        model="gpt-4.1-mini",
        api_key=OPENAI_API_KEY_LEGAL_AGENT,
        streaming=streaming,
    )

    # Register tools
    tools = [web_search_tool, save_legal_document_tool]
    log.info(f"[AGENT] Tools loaded: {[t.name for t in tools]}")

    # Create agent with system prompt and tools
    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=LegalPrompts.system_prompt(),
    )

    return agent


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """Get chat history for a conversation from database."""
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="legal_agent"
    )


def build_stage_prompt(state: ConversationState) -> str:
    """Build stage-specific instructions for the agent using centralized prompts."""
    
    if state.stage == WorkflowStage.COLLECT_DETAILS:
        return LegalPrompts.collect_details_prompt(
            document_type=state.document_type,
            document_details=state.document_details
        )
    
    elif state.stage == WorkflowStage.SEARCH:
        return LegalPrompts.search_prompt(
            document_type=state.document_type,
            document_details=state.document_details
        )
    
    elif state.stage == WorkflowStage.DRAFT:
        return LegalPrompts.draft_prompt(
            document_type=state.document_type,
            document_details=state.document_details,
            legal_context=state.legal_context
        )
    
    elif state.stage == WorkflowStage.AWAIT_APPROVAL:
        return LegalPrompts.await_approval_prompt(draft=state.draft)
    
    elif state.stage == WorkflowStage.SAVE:
        return LegalPrompts.save_prompt(
            document_type=state.document_type,
            draft=state.draft
        )
    
    return ""


async def run_agent_with_db(
    agent,
    user_input: str,
    conversation_id: str,
    db: Session
) -> Dict[str, Any]:
    """Run the agent with database-backed state and conversation history."""
    try:
        # Get current state from database
        state = get_state(conversation_id, db)
        log.info(f"[AGENT] Running agent for conversation: {conversation_id}, stage: {state.stage.value}")

        # Get chat history from database
        chat_history = get_chat_history(conversation_id)
        base_messages = chat_history.messages.copy()

        # Build stage-specific prompt
        stage_prompt = build_stage_prompt(state)

        # Initialize executor with db session
        executor = AgentExecutor(agent, conversation_id, db)

        # Build initial messages
        messages = executor.build_messages(base_messages, stage_prompt, user_input)

        # Execute agent
        output, detected_marker = await executor.execute_with_messages(messages)

        # Handle any workflow transitions
        if detected_marker:
            output = await executor.handle_transition(
                detected_marker,
                output,
                state,
                base_messages,
                build_stage_prompt
            )

        # Format final output
        final_state = get_state(conversation_id, db)
        output = executor.format_final_output(output, final_state)

        # Save to history
        chat_history.add_user_message(user_input)
        chat_history.add_ai_message(output)
        log.info(f"[AGENT] Saved messages to history for conversation: {conversation_id}")

        # Extract filename if present in output (format: "Document 'filename.docx' saved successfully!")
        filename = None
        match = re.search(r"Document\s*['\"]([^'\"]+\.docx)['\"]", output, re.IGNORECASE)
        if match:
            filename = match.group(1)
            log.info(f"[AGENT] Extracted filename from output: {filename}")

        return {
            "response": output,
            "conversation_id": conversation_id,
            "stage": final_state.stage.value,
            "filename": filename
        }

    except Exception as e:
        log.exception(f"[AGENT] Agent execution failed: {e}")
        return {"error": str(e)}


# ============================================================================
# LEGACY FUNCTIONS (kept for compatibility, will be removed in Phase 4)
# ============================================================================

def build_agent(user_id: str):
    """[DEPRECATED] Use create_legal_agent() instead."""
    log.warning("[AGENT] build_agent() is deprecated, use create_legal_agent()")
    return create_legal_agent()


async def run_agent(agent, user_input: str, session_id: str) -> Dict[str, Any]:
    """[DEPRECATED] Use run_agent_with_db() instead."""
    log.warning("[AGENT] run_agent() is deprecated, use run_agent_with_db()")
    # This old function won't work without db - kept only for reference
    return {"error": "This function is deprecated. Use run_agent_with_db() instead."}

