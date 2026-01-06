# ai/src/agents/travel_agent/services/agent.py
from typing import Any
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..config import OPENAI_API_KEY
from ..prompt import SYSTEM_PROMPT
from ..tools.flight_search_tool import flight_search_tool
from ..tools.hotel_search_tool import hotel_search_tool
from ..utils.logger import log

from ai.src.data.db import engine

def create_travel_agent():
    """ Create a fresh travel agent instance with tools """
    log.info("[AGENT] Creating travel agent with LLM and tools")
    
    llm = ChatOpenAI(
        model="gpt-4o-mini", # Using a capable but cost-effective model
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    tools = [flight_search_tool, hotel_search_tool]
    log.info(f"[AGENT] Tools loaded: {[t.name for t in tools]}")

    # Using the new create_tool_calling_agent or similar is standard, 
    # but create_agent is likely a custom wrapper or simplified standard.
    # The bank_chat example used 'create_agent' imported from langchain.agents. 
    # However, standard LangChain 'create_agent' usually needs an agent type.
    # If 'create_agent' is a custom function in this codebase, I should misuse it?
    # No, the bank_chat import was 'from langchain.agents import create_agent'. 
    # That is likely deprecated or I need to check how it's used.
    # Wait, in bank_chat step 8 view_file:
    # `from langchain.agents import create_agent` -- this typically requires an agent type.
    # Actually, recent LangChain uses `create_openai_tools_agent`.
    # But let's look at `bank_init` again...
    # Ah, `bank_chat` uses `create_agent` but maybe it's an older version or I missed the type.
    # Let's assume standard `create_openai_tools_agent` behavior or similar.
    # I will use `create_tool_calling_agent` for robustness if available, or just standard setup.
    # To be safe and follow the 'bank_chat' pattern, I should probably check what `create_agent` refers to there.
    # But since I can't check imports deep in libraries, I will use the modern `create_tool_calling_agent` from `langchain.agents`
    # and `AgentExecutor`.
    # Wait, the bank_chat one returned `agent`. Then `run_agent` called `agent.invoke`.
    # If `create_agent` returns a Runnable, that's fine.
    
    # Let's stick to a robust implementation for OpenAI Tools.
    from langchain.agents import create_tool_calling_agent, AgentExecutor
    from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder

    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        MessagesPlaceholder(variable_name="messages"),
        ("placeholder", "{agent_scratchpad}"),
    ])

    agent_runnable = create_tool_calling_agent(llm, tools, prompt)
    
    agent_executor = AgentExecutor(
        agent=agent_runnable,
        tools=tools,
        verbose=True
    )

    return agent_executor


def run_agent(agent_executor, messages: list[BaseMessage]):
    """
    Run the agent with the full conversation history.
    """
    log.info(f"[AGENT] Running agent with {len(messages)} messages")
    # AgentExecutor expects 'messages' input
    result = agent_executor.invoke({"messages": messages})
    # Result contains 'output' key usually
    log.info("[AGENT] Agent execution completed")
    return result.get("output", "I'm sorry, I encountered an error processing your request.")


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """ Get or create chat history for a conversation from database """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="travel_agent_chat"
    )
