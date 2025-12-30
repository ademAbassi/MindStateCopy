# ai/src/agents/qa_automation/agent_v2/mcp_agent.py
"""
QA Agent v2 - MCP-Based Implementation

This module implements the QA agent using Chrome DevTools MCP for direct browser control.
Based on the official chrome-devtools-mcp server.
"""

import asyncio
import logging
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession
from mcp.client.stdio import stdio_client

from .openai_client import get_openai_llm
from .prompts import SYSTEM_PROMPT_V2
from ..config_v2 import config_v2

log = logging.getLogger(__name__)

# Global MCP session storage (per agent instance)
_mcp_sessions = {}


async def initialize_mcp_session_async(session_id: str):
    """
    Initialize MCP session for a specific agent instance asynchronously
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        List of MCP tools
    """
    global _mcp_sessions
    
    if session_id in _mcp_sessions:
        # Session already initialized, return existing tools
        log.info(f"MCP session {session_id} already exists, returning existing tools")
        return _mcp_sessions[session_id]["tools"]
    
    try:
        log.info(f"Initializing new MCP session for {session_id}")
        
        # Create new MCP client connection using config
        client_context = stdio_client(config_v2.MCP_SERVER_PARAMS)
        read, write = await client_context.__aenter__()
        
        # Create session
        session_context = ClientSession(read, write)
        session = await session_context.__aenter__()
        await session.initialize()
        
        # Load tools from the Chrome DevTools MCP server
        mcp_tools = await load_mcp_tools(session)
        
        log.info(f"Loaded {len(mcp_tools)} MCP tools for session {session_id}")
        
        # Store session info
        _mcp_sessions[session_id] = {
            "session": session,
            "session_context": session_context,
            "client": (read, write),
            "client_context": client_context,
            "tools": mcp_tools
        }
        
        return mcp_tools
        
    except Exception as e:
        log.error(f"Failed to initialize MCP session {session_id}: {e}", exc_info=True)
        raise


async def cleanup_mcp_session_async(session_id: str):
    """
    Cleanup MCP session when agent is done
    
    Args:
        session_id: Unique identifier for this agent session
    """
    global _mcp_sessions
    
    if session_id in _mcp_sessions:
        try:
            log.info(f"Cleaning up MCP session {session_id}")
            session_info = _mcp_sessions[session_id]
            
            # Try to properly close session and client
            try:
                await session_info["session_context"].__aexit__(None, None, None)
            except Exception as e:
                log.warning(f"Error closing session context: {e}")
            
            try:
                await session_info["client_context"].__aexit__(None, None, None)
            except Exception as e:
                log.warning(f"Error closing client context: {e}")
            
            # Remove from storage
            del _mcp_sessions[session_id]
            log.info(f"MCP session {session_id} cleaned up successfully")
            
        except Exception as e:
            log.error(f"Error during MCP session cleanup: {e}", exc_info=True)


async def create_qa_agent_v2_async(session_id: str):
    """
    Create QA Agent v2 (MCP-based) asynchronously with OpenAI
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        Agent instance configured with MCP tools
    """
    try:
        log.info(f"Creating QA Agent v2 for session {session_id}")
        
        # Get OpenAI LLM
        llm = get_openai_llm()
        
        # Initialize MCP session and load tools
        mcp_tools = await initialize_mcp_session_async(session_id)
        
        # Create agent with MCP tools
        agent = create_agent(
            model=llm,
            tools=mcp_tools,
            system_prompt=SYSTEM_PROMPT_V2
        )
        
        log.info(f"QA Agent v2 created successfully for session {session_id}")
        return agent
        
    except Exception as e:
        log.error(f"Failed to create QA Agent v2: {e}", exc_info=True)
        raise


async def run_agent_v2_async(agent, messages):
    """
    Run the v2 agent asynchronously with given messages
    
    Args:
        agent: Agent instance
        messages: List of messages
        
    Returns:
        Agent response
    """
    try:
        log.info("Running QA Agent v2...")
        response = await agent.ainvoke({"messages": messages})
        log.info("QA Agent v2 execution completed")
        return response
        
    except Exception as e:
        log.error(f"Error running QA Agent v2: {e}", exc_info=True)
        raise


# Keep synchronous wrappers for compatibility but they should be called from thread pool
def create_qa_agent_v2(session_id: str):
    """
    Synchronous wrapper for creating QA Agent v2
    NOTE: This should be called from a thread pool executor in FastAPI
    
    Args:
        session_id: Unique identifier for this agent session
        
    Returns:
        Agent instance
    """
    return asyncio.run(create_qa_agent_v2_async(session_id))


def run_agent_v2(agent, messages):
    """
    Synchronous wrapper for running v2 agent
    NOTE: This should be called from a thread pool executor in FastAPI
    
    Args:
        agent: Agent instance
        messages: List of messages
        
    Returns:
        Agent response
    """
    return asyncio.run(run_agent_v2_async(agent, messages))


def cleanup_mcp_session(session_id: str):
    """
    Synchronous wrapper for cleanup
    
    Args:
        session_id: Unique identifier for this agent session
    """
    asyncio.run(cleanup_mcp_session_async(session_id))

