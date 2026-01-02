# ai/src/agents/qa_automation/agent_v2/mcp_agent.py

"""
QA Agent v2 - MCP-Based Implementation with Improved Snapshot Handling

This implementation removes the snapshot manager and relies on:
1. Clear system prompt instructions
2. Automatic snapshot refresh after navigation/clicks
3. Better error recovery
"""

import asyncio
import logging
from typing import Dict, Any

from langchain.agents import create_agent
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession
from mcp.client.stdio import stdio_client

from .openai_client import get_openai_llm
from .prompts import SYSTEM_PROMPT_V2
from ..config_v2 import config_v2

log = logging.getLogger(__name__)

_mcp_sessions: Dict[str, Dict[str, Any]] = {}


async def _create_mcp_session():
    """Create a new MCP session with Chrome DevTools."""
    client_context = stdio_client(config_v2.MCP_SERVER_PARAMS)
    read, write = await client_context.__aenter__()

    session_context = ClientSession(read, write)
    session = await session_context.__aenter__()
    await session.initialize()

    return session, client_context, session_context


async def initialize_mcp_session_async(session_id: str):
    """
    Initialize a new MCP session.

    Args:
        session_id: Unique identifier for this session

    Returns:
        The created agent
    """
    if session_id in _mcp_sessions:
        return _mcp_sessions[session_id]["agent"]

    log.info(f"Initializing MCP session: {session_id}")

    session, client_context, session_context = await _create_mcp_session()

    # Load MCP tools (without wrapper)
    mcp_tools = await load_mcp_tools(session)
    log.info(f"Loaded {len(mcp_tools)} MCP tools")

    llm = get_openai_llm()

    # Create agent with original tools
    agent = create_agent(
        model=llm,
        tools=mcp_tools,
        system_prompt=SYSTEM_PROMPT_V2,
    )

    _mcp_sessions[session_id] = {
        "agent": agent,
        "session": session,
        "client_context": client_context,
        "session_context": session_context,
    }

    log.info(f"✅ Agent initialized successfully")
    return agent


async def run_agent_v2_async(session_id: str, messages):
    """
    Run the agent with improved error recovery.

    Args:
        session_id: Session identifier
        messages: List of conversation messages

    Returns:
        Agent response
    """
    if session_id not in _mcp_sessions:
        raise RuntimeError(f"MCP session not initialized: {session_id}")

    agent = _mcp_sessions[session_id]["agent"]

    try:
        log.info(f"Running agent for session {session_id}")
        response = await agent.ainvoke({"messages": messages})
        log.info(f"✅ Agent execution completed successfully")
        return response

    except Exception as e:
        error_msg = str(e).lower()

        # Handle snapshot-related errors
        if any(keyword in error_msg for keyword in ["snapshot", "stale", "uid", "element not found"]):
            log.warning(f"⚠️ Snapshot/element error detected: {error_msg[:200]}")

            # Add clear recovery instructions
            recovery_message = {
                "role": "system",
                "content": (
                    "❌ ERROR DETECTED: The previous action failed.\n\n"
                    "RECOVERY STEPS:\n"
                    "1. IMMEDIATELY call take_snapshot() to refresh the page state\n"
                    "2. Look at the snapshot output to see the current page state\n"
                    "3. Analyze what happened:\n"
                    "   - Did the form get partially filled?\n"
                    "   - Did the page change unexpectedly?\n"
                    "   - Are the elements still visible?\n"
                    "4. Continue from where you left off using the NEW snapshot\n\n"
                    "IMPORTANT: Always take a fresh snapshot after ANY error before continuing.\n"
                    "The snapshot shows you the CURRENT state of the page."
                )
            }

            messages_with_recovery = messages + [recovery_message]

            try:
                response = await agent.ainvoke({"messages": messages_with_recovery})
                log.info(f"✅ Successfully recovered from error")
                return response
            except Exception as retry_error:
                log.error(f"❌ Recovery failed: {retry_error}")
                raise retry_error
        else:
            log.error(f"❌ Non-recoverable error: {e}")
            raise e


async def cleanup_mcp_session_async(session_id: str):
    """
    Clean up and close an MCP session.

    Args:
        session_id: Session identifier to clean up
    """
    if session_id not in _mcp_sessions:
        log.warning(f"Attempted to cleanup non-existent session: {session_id}")
        return

    session_info = _mcp_sessions.pop(session_id)

    try:
        await session_info["session_context"].__aexit__(None, None, None)
        await session_info["client_context"].__aexit__(None, None, None)
        log.info(f"✅ MCP session {session_id} closed successfully")
    except Exception as e:
        log.error(f"❌ Error closing MCP session {session_id}: {e}")


# Sync wrappers for backward compatibility
def create_qa_agent_v2(session_id: str):
    """Synchronous wrapper for initialize_mcp_session_async."""
    return asyncio.run(initialize_mcp_session_async(session_id))


def run_agent_v2(session_id: str, messages):
    """Synchronous wrapper for run_agent_v2_async."""
    return asyncio.run(run_agent_v2_async(session_id, messages))


def cleanup_mcp_session(session_id: str):
    """Synchronous wrapper for cleanup_mcp_session_async."""
    asyncio.run(cleanup_mcp_session_async(session_id))