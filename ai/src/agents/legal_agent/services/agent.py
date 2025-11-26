# ai/src/agents/legal_agent/services/agent.py
import os
from typing import Dict, Any

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, SystemMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from .state_store import get_state, update_state
from ..prompts import LegalPrompts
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
        tools = [web_search_tool]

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
    """Build stage-specific instructions for the agent."""

    if state.stage == "collect_details":
        return f"""
CURRENT STAGE: Collecting Information

Document Type: {state.document_type or "Not specified yet"}
Details Collected: {state.document_details or "None yet"}

YOUR TASK:
1. If document type is not clear, ask what type of document they need
2. Ask for ALL necessary information for this document type:
   - For mise en demeure: debtor name, amount owed, due date, creditor info
   - For contrat de crédit: parties, loan amount, interest rate, duration, payment terms
   - For garantie: guarantor, beneficiary, amount, conditions
3. Collect details naturally through conversation
4. Once you have ALL information, respond with: "READY_FOR_WEBSEARCH"

DO NOT proceed to web search until you have complete information.
"""

    elif state.stage == "search":
        return f"""
CURRENT STAGE: Web Search for Legal Requirements

Document Type: {state.document_type}
Details: {state.document_details}

YOUR TASK:
1. Use web_search tool to find current Tunisian legal requirements for "{state.document_type}"
2. Search for: legal format, required clauses, regulations in Tunisia
3. After getting search results, respond with: "READY_TO_DRAFT"
"""

    elif state.stage == "draft":
        return f"""
CURRENT STAGE: Drafting Document

Document Type: {state.document_type}
Details: {state.document_details}
Legal Context: {state.legal_context}

YOUR TASK:
Generate a complete, professional legal document in French following Tunisian legal format.
Include:
- Proper legal structure and headers
- All required clauses based on legal context
- Professional legal language
- All details from the collected information

After generating the draft, respond with: "DRAFT_READY"
"""

    elif state.stage == "await_approval":
        return f"""
CURRENT STAGE: Awaiting User Approval

Current Draft:
{state.draft}

YOUR TASK:
1. Show the draft to the user
2. Ask if they want to approve or make modifications
3. If they approve (keywords: approve, valider, oui, ok), respond with: "APPROVED"
4. If they want changes, make the modifications and ask for approval again
"""

    elif state.stage == "save":
        return f"""
CURRENT STAGE: Saving Document

Document Type: {state.document_type}
Final Draft: {state.draft}

YOUR TASK:
Use the save_legal_document tool to save this document.
- document_content: {state.draft}
- document_title: Generate appropriate title based on document type
- document_type: {state.document_type}
"""

    return ""


async def run_agent(agent, user_input: str, session_id: str) -> Dict[str, Any]:
    """ Run the agent with persistent conversation history """
    try:
        log.info(f"Running agent for session: {session_id}")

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
            update_state(session_id, stage="search")
            output = "Merci. Je vais maintenant rechercher les exigences légales en Tunisie..."

        elif "READY_TO_DRAFT" in output:
            # Extract legal context from previous messages
            legal_context = output.replace("READY_TO_DRAFT", "").strip()
            update_state(session_id, stage="draft", legal_context=legal_context)
            output = "Recherche terminée. Je prépare le brouillon du document..."

        elif "DRAFT_READY" in output:
            draft = output.replace("DRAFT_READY", "").strip()
            update_state(session_id, stage="await_approval", draft=draft)
            output = f"Voici le brouillon du document:\n\n{draft}\n\nSouhaitez-vous l'approuver ou faire des modifications?"

        elif "APPROVED" in output and state.stage == "await_approval":
            update_state(session_id, stage="save")
            output = "Parfait! J'enregistre votre document..."

        elif state.stage == "save" and "computer://" in output:
            update_state(session_id, stage="finished")

        # Save all messages to database
        chat_history.clear()
        for message in result["messages"]:
            chat_history.add_message(message)

        log.info(f"Agent response saved to session: {session_id}")

        return {
            "response": output,
            "session_id": session_id
        }

    except Exception as e:
        log.exception(f"Agent execution failed: {e}")
        return {"error": str(e)}
