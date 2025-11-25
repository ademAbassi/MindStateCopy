# ai/src/agents/legal_agent/services/agent.py
import os
from typing import Dict, Any

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from ..prompts import LegalPrompts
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

        # Create agent with system prompt (no tools yet)
        agent = create_agent(
            model=llm,
            tools=[],  # Empty for now, we'll add tools later
            system_prompt=LegalPrompts.system_prompt(),
        )

        log.info(f"Legal Agent initialized successfully for user: {user_id}")
        return agent

    except Exception as e:
        log.exception(f"Failed to initialize Legal Agent: {e}")
        raise


async def run_agent(agent, user_input: str, session_id: str) -> Dict[str, Any]:
    """ Run the agent with persistent conversation history """
    try:
        log.info(f"Running agent for session: {session_id}")

        # Initialize persistent chat history
        chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="legal_agent"
        )

        # Get existing messages from database
        messages = chat_history.messages.copy()

        # Add current user message
        messages.append(HumanMessage(content=user_input))

        # Invoke the agent with async
        result = await agent.ainvoke({"messages": messages})

        # Extract final response
        final_message = result["messages"][-1]
        output = final_message.content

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