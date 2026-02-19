# ai/src/generic_agents/tools/teams_mcp.py
"""
Microsoft Teams MCP (Model Context Protocol) tools.
Provides advanced Teams interactions via Model Context Protocol.
"""
import asyncio
import os
from typing import List, Any
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from langchain_mcp_adapters.tools import load_mcp_tools
from langchain_core.tools import BaseTool

from ..utils.logger import log

# Microsoft Graph credentials from environment
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")

# Global storage for MCP sessions to keep them alive
_teams_mcp_sessions = {}

async def get_teams_mcp_tools_async(conversation_id: str) -> List[Any]:
    """Asynchronous entry point to get Teams MCP tools via Microsoft Graph."""
    if conversation_id in _teams_mcp_sessions:
        return _teams_mcp_sessions[conversation_id]['tools']

    if not all([MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID]):
        log.warning(
            "[TEAMS_MCP] Missing Microsoft Graph credentials "
            "(MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID). "
            "Cannot load Teams MCP tools."
        )
        return []

    server_params = StdioServerParameters(
        command="npx",
        args=["-y", "@modelcontextprotocol/server-teams"],
        env={
            "MICROSOFT_CLIENT_ID": MICROSOFT_CLIENT_ID,
            "MICROSOFT_CLIENT_SECRET": MICROSOFT_CLIENT_SECRET,
            "MICROSOFT_TENANT_ID": MICROSOFT_TENANT_ID,
            "PATH": os.environ.get("PATH", "")
        }
    )

    try:
        log.info(f"[TEAMS_MCP] Initializing Teams MCP server for conversation {conversation_id}...")
        client_context = stdio_client(server_params)
        read, write = await client_context.__aenter__()

        session_context = ClientSession(read, write)
        session = await session_context.__aenter__()
        await session.initialize()

        tools = await load_mcp_tools(session)

        _teams_mcp_sessions[conversation_id] = {
            "tools": tools,
            "session": session,
            "client_context": client_context,
            "session_context": session_context
        }

        log.info(f"[TEAMS_MCP] Loaded {len(tools)} tools from Teams MCP server.")
        return list(tools)
    except Exception as e:
        log.error(f"[TEAMS_MCP] Failed to load Teams MCP tools: {e}")
        return []

def get_teams_mcp_tools(conversation_id: str) -> List[Any]:
    """Synchronous entry point to get Teams MCP tools."""
    try:
        # Use existing loop if available (FastAPI runs in a loop)
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = None

        if loop and loop.is_running():
            return asyncio.run_coroutine_threadsafe(get_teams_mcp_tools_async(conversation_id), loop).result()
        else:
            return asyncio.run(get_teams_mcp_tools_async(conversation_id))
    except Exception as e:
        log.error(f"[TEAMS_MCP] Error in get_teams_mcp_tools: {e}")
        return []

async def cleanup_teams_mcp_session(conversation_id: str):
    """Clean up Teams MCP session resources."""
    if conversation_id in _teams_mcp_sessions:
        info = _teams_mcp_sessions.pop(conversation_id)
        try:
            # Safely exit contexts
            if "session_context" in info:
                await info["session_context"].__aexit__(None, None, None)
            if "client_context" in info:
                await info["client_context"].__aexit__(None, None, None)
            log.info(f"[TEAMS_MCP] Session closed for conversation {conversation_id}")
        except Exception as e:
            log.error(f"[TEAMS_MCP] Error closing Teams MCP session: {e}")

