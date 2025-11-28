# ai/src/agents/legal_agent/services/agent.py
import os
import re
from typing import Dict, Any

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, SystemMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from .state_store import get_state, update_state
from ..prompts import LegalPrompts
from ..tools.document_generator import save_legal_document_tool
from ..tools.web_search import web_search_tool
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
    
    if state.stage == "collect_details":
        return LegalPrompts.collect_details_prompt(
            document_type=state.document_type,
            document_details=state.document_details
        )
    
    elif state.stage == "search":
        return LegalPrompts.search_prompt(
            document_type=state.document_type,
            document_details=state.document_details
        )
    
    elif state.stage == "draft":
        return LegalPrompts.draft_prompt(
            document_type=state.document_type,
            document_details=state.document_details,
            legal_context=state.legal_context
        )
    
    elif state.stage == "await_approval":
        return LegalPrompts.await_approval_prompt(draft=state.draft)
    
    elif state.stage == "save":
        return LegalPrompts.save_prompt(
            document_type=state.document_type,
            draft=state.draft
        )
    
    return ""


async def run_agent(agent, user_input: str, session_id: str) -> Dict[str, Any]:
    """ Run the agent with persistent conversation history """
    try:
        log.info(f"Running agent for session: {session_id}, stage: {get_state(session_id).stage}")

        # Get current state
        state = get_state(session_id)

        # Initialize persistent chat history
        chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="legal_agent"
        )

        # Get existing messages from database
        messages = chat_history.messages.copy()

        # Add stage-specific system message
        stage_prompt = build_stage_prompt(state)
        messages.append(SystemMessage(content=stage_prompt))

        # Add current user message
        messages.append(HumanMessage(content=user_input))

        # Invoke the agent with async
        result = await agent.ainvoke({"messages": messages})

        # Extract final response
        final_message = result["messages"][-1]
        output = final_message.content

        # Update state based on agent's response markers
        if "READY_FOR_WEBSEARCH" in output:
            # Extract collected details from conversation
            details = user_input  # Store the user's details
            update_state(session_id,
                         stage="search",
                         document_type=state.document_type or "mise en demeure",
                         document_details=details)

            # Automatically trigger web search
            log.info("Transitioning to search stage - triggering web search")
            messages_search = messages.copy()
            stage_prompt_search = build_stage_prompt(get_state(session_id))
            messages_search.append(SystemMessage(content=stage_prompt_search))
            messages_search.append(HumanMessage(content="Perform the web search now"))

            result = await agent.ainvoke({"messages": messages_search})
            final_message = result["messages"][-1]
            output = final_message.content

        if "READY_TO_DRAFT" in output:
            # Extract legal context from output
            legal_context = output.replace("READY_TO_DRAFT", "").strip()
            update_state(session_id, stage="draft", legal_context=legal_context)

            # Automatically trigger draft generation
            log.info("Transitioning to draft stage - generating document")
            messages_draft = messages.copy()
            stage_prompt_draft = build_stage_prompt(get_state(session_id))
            messages_draft.append(SystemMessage(content=stage_prompt_draft))
            messages_draft.append(HumanMessage(content="Generate the document draft now"))

            result = await agent.ainvoke({"messages": messages_draft})
            final_message = result["messages"][-1]
            output = final_message.content

        if "DRAFT_READY" in output:
            draft = output.replace("DRAFT_READY", "").strip()
            update_state(session_id, stage="await_approval", draft=draft)
            output = f"Voici le brouillon du document:\n\n{draft}\n\nSouhaitez-vous l'approuver ou faire des modifications?"

        elif "APPROVED" in output and state.stage == "await_approval":
            update_state(session_id, stage="save")

            # Automatically trigger save
            log.info("Document approved - saving")
            messages_save = messages.copy()
            stage_prompt_save = build_stage_prompt(get_state(session_id))
            messages_save.append(SystemMessage(content=stage_prompt_save))

            result = await agent.ainvoke({"messages": messages_save})
            final_message = result["messages"][-1]
            output = final_message.content

        # Extract filename if present in output
        filename = None
        match = re.search(r'/download/([^\s"]+\.docx)', output)
        if match:
            filename = match.group(1)

        return {
            "response": output,
            "session_id": session_id,
            "stage": get_state(session_id).stage,
            "filename": filename
        }

    except Exception as e:
        log.exception(f"Agent execution failed: {e}")
        return {"error": str(e)}
