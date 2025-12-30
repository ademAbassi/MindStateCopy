"""
QA Agent v2 - MCP-Based Implementation (WITH Snapshots)

This module implements the QA agent using Chrome DevTools MCP for direct browser control.
Snapshots are ENABLED because they're required by Chrome DevTools MCP tools.
"""

import asyncio
import logging
from typing import Dict, Any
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
_mcp_sessions: Dict[str, Dict[str, Any]] = {}


async def _create_mcp_session():
    """Create a new MCP client session"""
    try:
        client_context = stdio_client(config_v2.MCP_SERVER_PARAMS)
        read, write = await client_context.__aenter__()

        session_context = ClientSession(read, write)
        session = await session_context.__aenter__()
        await session.initialize()

        return session, client_context, session_context

    except FileNotFoundError as e:
        error_msg = (
            f"MCP Server initialization failed: npx command not found.\n\n"
            f"To fix: Install Node.js from https://nodejs.org/\n"
            f"Original error: {e}"
        )
        log.error(error_msg)
        raise RuntimeError(error_msg) from e


def _filter_problematic_tools(mcp_tools):
    """
    Filter out tools that cause issues but keep snapshots (REQUIRED by Chrome DevTools MCP)

    Chrome DevTools MCP requires snapshots for DOM inspection and interaction.
    We only filter out tools that:
    1. Return large binary data (screenshots as base64 images)
    2. Cause timeout errors

    We KEEP snapshot tools because they're essential for the MCP workflow.

    Args:
        mcp_tools: List of MCP tools

    Returns:
        Filtered list without problematic tools
    """
    filtered_tools = []

    # Only block tools that return large binary data
    blocked_keywords = [
        'screenshot',  # Returns base64 image - causes API token limits
        'capture_screen',  # Returns binary data
        'save_screenshot',  # File operations
    ]

    # KEEP these - they're required by Chrome DevTools MCP:
    # - take_snapshot (captures DOM state)
    # - get_snapshot (retrieves DOM state)
    # - All navigation and interaction tools depend on snapshots

    for tool in mcp_tools:
        tool_name_lower = tool.name.lower()
        tool_desc_lower = getattr(tool, 'description', '').lower()

        # Check if tool returns binary image data
        is_screenshot = any(
            keyword in tool_name_lower or keyword in tool_desc_lower
            for keyword in blocked_keywords
        )

        # Special case: Keep snapshot tools even if they have "shot" in name
        is_snapshot_tool = 'snapshot' in tool_name_lower and 'screen' not in tool_name_lower

        if is_screenshot and not is_snapshot_tool:
            log.info(f"🚫 Filtering out screenshot tool: {tool.name}")
        else:
            filtered_tools.append(tool)
            if is_snapshot_tool:
                log.info(f"✅ Keeping snapshot tool: {tool.name} (REQUIRED by MCP)")

    log.info(f"Filtered {len(mcp_tools)} tools -> {len(filtered_tools)} tools (removed {len(mcp_tools) - len(filtered_tools)} screenshot tools)")
    return filtered_tools


async def initialize_mcp_session_async(session_id: str):
    """Initialize MCP session for a specific agent instance"""
    global _mcp_sessions

    if session_id in _mcp_sessions:
        log.info(f"MCP session {session_id} already exists")
        return _mcp_sessions[session_id]["agent"]

    try:
        log.info(f"Initializing new MCP session for {session_id}")

        session, client_context, session_context = await _create_mcp_session()
        mcp_tools = await load_mcp_tools(session)
        log.info(f"Loaded {len(mcp_tools)} MCP tools")

        # Filter only problematic tools (keep snapshots!)
        filtered_tools = _filter_problematic_tools(mcp_tools)

        # Log available tools for debugging
        tool_names = [t.name for t in filtered_tools]
        log.info(f"Available tools: {', '.join(tool_names)}")

        llm = get_openai_llm()

        # Create agent with filtered tools
        agent = create_agent(
            model=llm,
            tools=filtered_tools,
            system_prompt=SYSTEM_PROMPT_V2
        )

        _mcp_sessions[session_id] = {
            "agent": agent,
            "session": session,
            "session_context": session_context,
            "client_context": client_context,
            "tools": filtered_tools
        }

        log.info(f"QA Agent v2 created successfully for {session_id} with {len(filtered_tools)} tools")
        return agent

    except Exception as e:
        log.error(f"Failed to initialize MCP session: {e}", exc_info=True)
        raise RuntimeError(f"MCP initialization failed: {e}") from e


async def cleanup_mcp_session_async(session_id: str):
    """Cleanup MCP session"""
    global _mcp_sessions

    if session_id not in _mcp_sessions:
        return

    try:
        log.info(f"Cleaning up MCP session {session_id}")
        session_info = _mcp_sessions[session_id]

        try:
            await session_info["session_context"].__aexit__(None, None, None)
        except Exception as e:
            log.warning(f"Error closing session: {e}")

        try:
            await session_info["client_context"].__aexit__(None, None, None)
        except Exception as e:
            log.warning(f"Error closing client: {e}")

        del _mcp_sessions[session_id]
        log.info(f"MCP session {session_id} cleaned up")

    except Exception as e:
        log.error(f"Error during cleanup: {e}", exc_info=True)


async def run_agent_v2_async(session_id: str, messages):
    """
    Run the v2 agent with given messages
    """
    global _mcp_sessions

    if session_id not in _mcp_sessions:
        raise ValueError(f"Session {session_id} not found")

    try:
        log.info(f"Running QA Agent v2 for session {session_id}")
        agent = _mcp_sessions[session_id]["agent"]

        # Run agent
        response = await agent.ainvoke({"messages": messages})

        log.info(f"Agent execution completed for session {session_id}")
        return response

    except Exception as e:
        log.error(f"Error running agent: {e}", exc_info=True)
        raise


# Synchronous wrappers
def create_qa_agent_v2(session_id: str):
    return asyncio.run(initialize_mcp_session_async(session_id))


def run_agent_v2(session_id: str, messages):
    return asyncio.run(run_agent_v2_async(session_id, messages))


def cleanup_mcp_session(session_id: str):
    asyncio.run(cleanup_mcp_session_async(session_id))