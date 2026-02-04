# ai/src/generic_agents/services/agent.py
import os
from typing import List, Optional
from dotenv import load_dotenv

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_core.messages import BaseMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

from sqlalchemy.orm import Session

from ai.src.data.db import engine
from ...generic_agents.prompt import BasePrompts
from ...generic_agents.tools.web_search import web_search_tool
from ...generic_agents.tools.code_interpreter import code_interpreter_tool
from ...generic_agents.tools.file_search import create_file_search_tool
from ...generic_agents.mcp.client import get_integration_tools

load_dotenv()

OPENAI_API_KEY_GENERIC_AGENT = os.getenv("OPENAI_API_KEY_GENERIC_AGENT")


async def create_generic_agent(
    model: str,
    temperature: float = 0.7,
    base_prompt: Optional[str] = None,
    enable_web_search: bool = False,
    enable_code_interpreter: bool = False,
    enable_file_search: bool = False,
    enable_drive: bool = False,
    vector_store_id: Optional[str] = None,
    streaming: bool = True,
    user_id: Optional[str] = None,
    db: Optional[Session] = None,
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
    if enable_drive:
        # Load OneDrive/Microsoft tools using user's tokens
        if user_id and db:
            drive_tools = await get_integration_tools(user_id, db, providers=['microsoft'])
            tools.extend(drive_tools)
        else:
            print("[AGENT] Warning: enable_drive=True but no user_id/db provided. Skipping drive tools.")

    # Build system prompt
    system_prompt = BasePrompts.system_prompt()
    if base_prompt:
        system_prompt += f"\n\n{base_prompt}"

    # Add tool-specific instructions
    if enable_web_search:
        system_prompt += (
            "\n\nYou have access to web search. Use it to answer questions about "
            "current events, recent developments, real-time information, or any "
            "topic requiring up-to-date data."
        )
    if enable_code_interpreter:
        system_prompt += (
            "\n\nYou have access to code interpreter. Use it to perform calculations, "
            "data analysis, file processing, or execute Python code for computational tasks."
        )
    if enable_file_search:
        system_prompt += (
            "\n\nYou have access to file search. Use it to search through uploaded files "
            "and documents in this conversation. Use it when the user asks about content "
            "from files they've shared."
        )

    if enable_drive:
        system_prompt += (
            "\n\nYou have access to Microsoft OneDrive integration. You can list files, "
            "search for documents, read file contents, upload files, and create folders "
            "in the user's OneDrive. Use these tools when the user asks about their OneDrive files."
        )

    # Create agent
    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=system_prompt,
    )
    
    return agent


async def run_agent(agent, messages: List[BaseMessage]):
    """ Run the agent with the full conversation history """
    result = await agent.ainvoke({"messages": messages})
    return result


def get_chat_history(session_id: str) -> SQLChatMessageHistory:
    """ Get  chat history for a session from database """
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="generic_agent_history"
    )
