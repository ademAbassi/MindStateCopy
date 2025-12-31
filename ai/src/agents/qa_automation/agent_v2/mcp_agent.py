# ai/src/agents/qa_automation/agent_v2/mcp_agent.py

"""
QA Agent v2 - MCP-Based Implementation (Correct Snapshot Handling)

This implementation strictly follows Chrome DevTools MCP snapshot rules.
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

    # ⚠️ DO NOT FILTER TOOLS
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
    if session_id not in _mcp_sessions:
        raise RuntimeError("MCP session not initialized")

    agent = _mcp_sessions[session_id]["agent"]

    # 🔒 IMPORTANT: Each run starts from a clean execution
    # The agent must take its own snapshot at step 1
    response = await agent.ainvoke(
        {
            "messages": messages,
            "reset_state": True,  # prevents UID reuse
        }
    )

    return response


async def cleanup_mcp_session_async(session_id: str):
    if session_id not in _mcp_sessions:
        return

    session_info = _mcp_sessions.pop(session_id)

    await session_info["session_context"].__aexit__(None, None, None)
    await session_info["client_context"].__aexit__(None, None, None)

    log.info(f"MCP session {session_id} closed")


# Sync wrappers
def create_qa_agent_v2(session_id: str):
    return asyncio.run(initialize_mcp_session_async(session_id))


def run_agent_v2(session_id: str, messages):
    return asyncio.run(run_agent_v2_async(session_id, messages))


def cleanup_mcp_session(session_id: str):
    asyncio.run(cleanup_mcp_session_async(session_id))
