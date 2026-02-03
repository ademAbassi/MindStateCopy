# ai/src/generic_agents/services/agent.py
import os
from typing import List, Optional
from dotenv import load_dotenv

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_core.messages import BaseMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from ...generic_agents.prompt import BasePrompts
from ...generic_agents.tools.web_search import web_search_tool
from ...generic_agents.tools.code_interpreter import code_interpreter_tool
from ...generic_agents.tools.file_search import create_file_search_tool

load_dotenv()

OPENAI_API_KEY_GENERIC_AGENT = os.getenv("OPENAI_API_KEY_GENERIC_AGENT")


def create_generic_agent(
    model: str,
    temperature: float = 0.7,
    base_prompt: Optional[str] = None,
    enable_web_search: bool = False,
    enable_code_interpreter: bool = False,
    enable_file_search: bool = False,
    vector_store_id: Optional[str] = None,
    streaming: bool = True,
):
    """ Create a generic LangChain agent with configurable tools """
    # Initialize LLM
    llm = ChatOpenAI(
        model=model,
        api_key=OPENAI_API_KEY_GENERIC_AGENT,
        temperature=temperature,
        streaming=streaming,
    )
    
    # Build tools list based on configuration
    tools = []
    if enable_web_search:
        tools.append(web_search_tool)
    if enable_code_interpreter:
        tools.append(code_interpreter_tool)
    if enable_file_search and vector_store_id:
        tools.append(create_file_search_tool(vector_store_id))
    
    # Build cache-friendly system prompt
    system_prompt = BasePrompts.build_system_prompt(
        custom_prompt=base_prompt,
        enable_web_search=enable_web_search,
        enable_code_interpreter=enable_code_interpreter,
        enable_file_search=enable_file_search,
    )
    
    # Create agent
    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=system_prompt,
    )
    
    return agent


def run_agent(agent, messages: List[BaseMessage]):
    """ Run the agent with the full conversation history """
    result = agent.invoke({"messages": messages})
    return result


def get_chat_history(session_id: str) -> SQLChatMessageHistory:
    """ Get  chat history for a session from database """
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="generic_agent_history"
    )
