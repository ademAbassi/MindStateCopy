# ai/src/agents/qa_automation/agent_v2/mcp_agent.py
"""
QA Agent v2 - MCP-Based Implementation

This module implements the QA agent using Chrome DevTools MCP for direct browser control.
Based on the official chrome-devtools-mcp server.
"""

import asyncio
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession
from mcp.client.stdio import stdio_client

from .openai_client import get_openai_llm
from .prompts import SYSTEM_PROMPT_V2
from ..config_v2 import config_v2

# Global MCP session storage (per agent instance)
_mcp_sessions = {}


async def initialize_mcp_session(session_id: str):
    """
    Initialize MCP session for a specific agent instance
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        List of MCP tools
    """
    global _mcp_sessions
    
    if session_id in _mcp_sessions:
        # Session already initialized, return existing tools
        return _mcp_sessions[session_id]["tools"]
    
    # Create new MCP client connection using config
    read, write = await stdio_client(config_v2.MCP_SERVER_PARAMS).__aenter__()
    
    # Create session
    session = await ClientSession(read, write).__aenter__()
    await session.initialize()
    
    # Load tools from the Chrome DevTools MCP server
    mcp_tools = await load_mcp_tools(session)
    
    # Store session info
    _mcp_sessions[session_id] = {
        "session": session,
        "client": (read, write),
        "tools": mcp_tools
    }
    
    return mcp_tools


async def cleanup_mcp_session(session_id: str):
    """
    Cleanup MCP session when agent is done
    
    Args:
        session_id: Unique identifier for this agent session
    """
    global _mcp_sessions
    
    if session_id in _mcp_sessions:
        # Cleanup session
        del _mcp_sessions[session_id]


async def create_qa_agent_v2_async(session_id: str):
    """
    Create QA Agent v2 (MCP-based) asynchronously with OpenAI
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        Agent instance configured with MCP tools
    """
    # Get OpenAI LLM
    llm = get_openai_llm()
    
    # Initialize MCP session and load tools
    mcp_tools = await initialize_mcp_session(session_id)
    
    # Create agent with MCP tools
    agent = create_agent(
        model=llm,
        tools=mcp_tools,
        system_prompt=SYSTEM_PROMPT_V2
    )
    
    return agent


def create_qa_agent_v2(session_id: str):
    """
    Synchronous wrapper for creating QA Agent v2
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        Agent instance
    """
    return asyncio.run(create_qa_agent_v2_async(session_id))


async def run_agent_v2_async(agent, messages):
    """
    Run the v2 agent asynchronously with given messages
    
    Args:
        agent: Agent instance
        messages: List of messages
        
    Returns:
        Agent response
    """
    response = await agent.ainvoke({"messages": messages})
    return response


def run_agent_v2(agent, messages):
    """
    Synchronous wrapper for running v2 agent
    
    Args:
        agent: Agent instance
        messages: List of messages
        
    Returns:
        Agent response
    """
    return asyncio.run(run_agent_v2_async(agent, messages))
