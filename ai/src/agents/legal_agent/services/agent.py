# ai/src/agents/legal_agent/services/agent.py
import os
import re
from typing import Dict, Any

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from .state_store import get_state
from .agent_executor import AgentExecutor
from ..prompts import LegalPrompts
from ..tools.document_generator import save_legal_document_tool
from ..tools.web_search import web_search_tool
from ..workflow import WorkflowStage
from ..utils import log

load_dotenv()

OPENAI_API_KEY_LEGAL = os.getenv("OPENAI_API_KEY_LEGAL")

def build_agent(user_id: str):
    """ Initialize the LangChain agent """
    try:
        log.info(f"Initializing Legal Agent for user: {user_id}")


        # Initialize LLM
        llm = ChatOpenAI(
            model="gpt-4.1-mini",
            api_key=OPENAI_API_KEY_LEGAL
        )

        # Register tools
        tools = [web_search_tool, save_legal_document_tool]

        # Create agent with system prompt and tools
        agent = create_agent(
            model=llm,
            tools=tools,
            system_prompt=LegalPrompts.system_prompt(),
        )

        log.info(f"Legal Agent initialized successfully for user: {user_id}")
        return agent

    except Exception as e:
        log.exception(f"Failed to initialize Legal Agent: {e}")
        raise


def build_stage_prompt(state) -> str:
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



async def run_agent(agent, user_input: str, session_id: str) -> Dict[str, Any]:
    """Run the agent with persistent conversation history"""
    try:
        # Get current state
        state = get_state(session_id)
        log.info(f"Running agent for session: {session_id}, stage: {state.stage.value}")

        # Initialize persistent chat history
        chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="legal_agent"
        )

        # Get existing messages from database
        base_messages = chat_history.messages.copy()

        # Build stage-specific prompt
        stage_prompt = build_stage_prompt(state)

        # Initialize executor
        executor = AgentExecutor(agent, session_id)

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
        output = executor.format_final_output(output, get_state(session_id))

        chat_history.add_user_message(user_input)
        chat_history.add_ai_message(output)

        # Extract filename if present in output
        filename = None
        match = re.search(r'/download/([^\s"]+\.docx)', output)
        if match:
            filename = match.group(1)

        return {
            "response": output,
            "session_id": session_id,
            "stage": get_state(session_id).stage.value,
            "filename": filename
        }

    except Exception as e:
        log.exception(f"Agent execution failed: {e}")
        return {"error": str(e)}
