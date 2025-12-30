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
from ...generic_agents.tools.file_search import file_search_tool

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
):
    """ Create a generic LangChain agent with configurable tools """
    # Initialize LLM
    llm = ChatOpenAI(
        model=model,
        api_key=OPENAI_API_KEY_GENERIC_AGENT,
        temperature=temperature,
    )
    
    # Build tools list based on configuration
    tools = []
    if enable_web_search:
        tools.append(web_search_tool)
    if enable_code_interpreter:
        tools.append(code_interpreter_tool)
    if enable_file_search and vector_store_id:
        # Create a wrapper function with the vector_store_id baked in
        def file_search_with_vector_store(query: str) -> str:
            """Search through uploaded files using OpenAI file search"""
            from ...generic_agents.tools.file_search import file_search_func
            return file_search_func(query, vector_store_id)
        
        # Create a new StructuredTool with the wrapper
        from langchain_core.tools import StructuredTool
        from pydantic import BaseModel, Field
        
        class FileSearchQueryInput(BaseModel):
            """Input schema for file search"""
            query: str = Field(description="Search query to find information in uploaded files")
        
        file_search_tool_instance = StructuredTool.from_function(
            name="file_search",
            description=(
                "Search through uploaded files and documents in the conversation. "
                "Use this tool to find specific information, answer questions based on "
                "uploaded documents, or retrieve data from files the user has shared."
            ),
            func=file_search_with_vector_store,
            args_schema=FileSearchQueryInput,
        )
        tools.append(file_search_tool_instance)
    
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
