# ai/src/agents/qa_automation/agent_v2/mcp_agent.py

"""
QA Agent v2 - MCP-Based Implementation (FIXED Snapshot Handling)

This implementation adds automatic snapshot recovery for stale snapshot errors.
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
    client_context = stdio_client(config_v2.MCP_SERVER_PARAMS)
    read, write = await client_context.__aenter__()

    session_context = ClientSession(read, write)
    session = await session_context.__aenter__()
    await session.initialize()

    return session, client_context, session_context


async def initialize_mcp_session_async(session_id: str):
    if session_id in _mcp_sessions:
        return _mcp_sessions[session_id]["agent"]

    log.info(f"Initializing MCP session: {session_id}")

    session, client_context, session_context = await _create_mcp_session()

    # Load all MCP tools
    mcp_tools = await load_mcp_tools(session)
    log.info(f"Loaded {len(mcp_tools)} MCP tools")

    llm = get_openai_llm()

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

    return agent


async def run_agent_v2_async(session_id: str, messages):
    """
    Run the agent with automatic stale snapshot recovery.

    If a stale snapshot error occurs, this will:
    1. Detect the error
    2. Add guidance to take a fresh snapshot
    3. Retry the agent invocation once
    """
    if session_id not in _mcp_sessions:
        raise RuntimeError("MCP session not initialized")

    agent = _mcp_sessions[session_id]["agent"]

    try:
        # First attempt
        response = await agent.ainvoke({"messages": messages})
        return response

    except Exception as e:
        error_msg = str(e).lower()

        # Check if this is a stale snapshot error
        if "stale snapshot" in error_msg or "no snapshot found" in error_msg:
            log.warning(f"Stale snapshot detected in session {session_id}, adding recovery guidance")

            # Add a system message guiding the agent to take a fresh snapshot
            recovery_message = {
                "role": "system",
                "content": (
                    "⚠️ SNAPSHOT ERROR DETECTED: The previous action failed because the snapshot is stale. "
                    "YOU MUST NOW:\n"
                    "1. Call take_snapshot() immediately to get a fresh snapshot\n"
                    "2. Then retry the failed action using the new snapshot\n"
                    "3. Continue with the test execution\n\n"
                    "Remember: After ANY action that changes the DOM (navigation, clicks, form submissions), "
                    "you MUST call take_snapshot() before the next interaction."
                )
            }

            # Append recovery guidance and retry
            messages_with_recovery = messages + [recovery_message]

            try:
                response = await agent.ainvoke({"messages": messages_with_recovery})
                log.info(f"Successfully recovered from stale snapshot in session {session_id}")
                return response
            except Exception as retry_error:
                log.error(f"Recovery attempt failed: {retry_error}")
                raise retry_error
        else:
            # Not a snapshot error, re-raise original exception
            raise e


async def cleanup_mcp_session_async(session_id: str):
    if session_id not in _mcp_sessions:
        return

    session_info = _mcp_sessions.pop(session_id)

    try:
        await session_info["session_context"].__aexit__(None, None, None)
        await session_info["client_context"].__aexit__(None, None, None)
        log.info(f"MCP session {session_id} closed")
    except Exception as e:
        log.error(f"Error closing MCP session {session_id}: {e}")


# Sync wrappers
def create_qa_agent_v2(session_id: str):
    return asyncio.run(initialize_mcp_session_async(session_id))


def run_agent_v2(session_id: str, messages):
    return asyncio.run(run_agent_v2_async(session_id, messages))


def cleanup_mcp_session(session_id: str):
    asyncio.run(cleanup_mcp_session_async(session_id))