# ai/src/generic_agents/services/agent.py
from typing import List, Optional
from dotenv import load_dotenv

from langchain.agents import create_agent
from langchain_core.messages import BaseMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine
from ...generic_agents.prompt import BasePrompts
from ...generic_agents.tools.web_search import web_search_tool
from ...generic_agents.tools.code_interpreter import code_interpreter_tool
from ...generic_agents.tools.file_search import create_file_search_tool
from ...generic_agents.tools.email_tool import email_tool
from ...generic_agents.tools.teams_tool import teams_tool
from ...generic_agents.tools.slack_tool import slack_tool
from ...generic_agents.tools.github_tool import github_tools
from ...generic_agents.tools.document_generator import document_generator_tool
from ...generic_agents.services.llm_factory import get_llm, is_claude_model, is_grok_model, is_nebius_model
from ...generic_agents.utils.logger import log

load_dotenv()


async def create_generic_agent(
    model: str,
    temperature: float = 0.7,
    base_prompt: Optional[str] = None,
    enable_web_search: bool = False,
    enable_code_interpreter: bool = False,
    enable_file_search: bool = False,
    vector_store_id: Optional[str] = None,
    enable_github_mcp: bool = False,
    enable_outlook_mcp: bool = False,
    enable_teams_mcp: bool = False,
    enable_sharepoint_mcp: bool = False,
    github_repo_url: Optional[str] = None,
    conversation_id: Optional[str] = None,
    streaming: bool = True,
    sender_info: dict = None,
):
    """
    Create a generic LangChain agent with requested tools.
    """
    from ...generic_agents.tools.github_mcp import get_github_mcp_tools_async
    # Initialize LLM via factory
    llm = get_llm(model, temperature, streaming)
    
    # Check if using non-OpenAI provider (some tools are OpenAI-only)
    using_non_openai = is_claude_model(model) or is_grok_model(model) or is_nebius_model(model)
    
    # Build tools list based on configuration
    tools = [email_tool, teams_tool, slack_tool, document_generator_tool]
    tools.extend(github_tools)
    
    # Add GitHub MCP tools if enabled
    if enable_github_mcp and conversation_id:
        log.info(f"[AGENT] Loading GitHub MCP tools for conversation: {conversation_id}")
        mcp_tools = await get_github_mcp_tools_async(conversation_id)
        if mcp_tools:
            tools.extend(mcp_tools)
            log.info(f"[AGENT] Added {len(mcp_tools)} GitHub MCP tools")

    # Add Outlook MCP tools if enabled
    if enable_outlook_mcp and conversation_id:
        from ..tools.outlook_mcp import get_outlook_mcp_tools_async
        log.info(f"[AGENT] Loading Outlook MCP tools for conversation: {conversation_id}")
        outlook_mcp_tools = await get_outlook_mcp_tools_async(conversation_id)
        if outlook_mcp_tools:
            tools.extend(outlook_mcp_tools)
            log.info(f"[AGENT] Added {len(outlook_mcp_tools)} Outlook MCP tools")

    # Add Teams MCP tools if enabled
    if enable_teams_mcp and conversation_id:
        from ..tools.teams_mcp import get_teams_mcp_tools_async
        log.info(f"[AGENT] Loading Teams MCP tools for conversation: {conversation_id}")
        teams_mcp_tools = await get_teams_mcp_tools_async(conversation_id)
        if teams_mcp_tools:
            tools.extend(teams_mcp_tools)
            log.info(f"[AGENT] Added {len(teams_mcp_tools)} Teams MCP tools")

    # Add SharePoint MCP tools if enabled
    if enable_sharepoint_mcp and conversation_id:
        from ..tools.sharepoint_mcp import get_sharepoint_mcp_tools_async
        log.info(f"[AGENT] Loading SharePoint MCP tools for conversation: {conversation_id}")
        sharepoint_mcp_tools = await get_sharepoint_mcp_tools_async(conversation_id)
        if sharepoint_mcp_tools:
            tools.extend(sharepoint_mcp_tools)
            log.info(f"[AGENT] Added {len(sharepoint_mcp_tools)} SharePoint MCP tools")

    # Web search works with all providers
    if enable_web_search:
        tools.append(web_search_tool)
    
    # Code interpreter and file search are OpenAI-only
    if enable_code_interpreter:
        if using_non_openai:
            log.info("[AGENT] Code interpreter disabled - OpenAI-only tool")
        else:
            tools.append(code_interpreter_tool)
    
    if enable_file_search and vector_store_id:
        if using_non_openai:
            log.info("[AGENT] File search disabled - OpenAI-only tool")
        else:
            tools.append(create_file_search_tool(vector_store_id))
    
    # Build cache-friendly system prompt
    # For non-OpenAI providers, don't mention disabled tools in the prompt
    system_prompt = BasePrompts.build_system_prompt(
        custom_prompt=base_prompt,
        enable_web_search=enable_web_search,
        enable_code_interpreter=enable_code_interpreter and not using_non_openai,
        enable_file_search=enable_file_search and not using_non_openai,
        enable_github_mcp=enable_github_mcp,
        enable_outlook_mcp=enable_outlook_mcp,
        enable_teams_mcp=enable_teams_mcp,
        enable_sharepoint_mcp=enable_sharepoint_mcp,
        github_repo_url=github_repo_url,
        model_name=model,
        sender_info=sender_info,
    )
    
    # Create agent
    log.info(f"[AGENT] Initializing agent with {len(tools)} tools: {[t.name for t in tools]}")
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
