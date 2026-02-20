# ai/src/generic_agents/tools/sharepoint_mcp.py
"""
Microsoft SharePoint MCP (Model Context Protocol) tools.
Provides advanced SharePoint interactions via Model Context Protocol.
"""
import asyncio
import os
import traceback
from typing import List, Any
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from langchain_mcp_adapters.tools import load_mcp_tools

from ..utils.logger import log

# Microsoft Graph credentials from environment
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")

# Global storage for MCP sessions to keep them alive
_sharepoint_mcp_sessions = {}


async def _mcp_session_runner(server_params: StdioServerParameters,
                              session_ready: asyncio.Future,
                              shutdown_event: asyncio.Event):
    """Own the MCP stdio + session context within a single task."""
    try:
        async with stdio_client(server_params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                if not session_ready.done():
                    session_ready.set_result(session)
                await shutdown_event.wait()
    except Exception as e:
        if not session_ready.done():
            session_ready.set_exception(e)
        # Swallow to avoid "Task exception was never retrieved".
        return


async def _create_mcp_session(server_params: StdioServerParameters):
    loop = asyncio.get_running_loop()
    session_ready: asyncio.Future = loop.create_future()
    shutdown_event = asyncio.Event()
    manager_task = asyncio.create_task(
        _mcp_session_runner(server_params, session_ready, shutdown_event)
    )
    session = await session_ready
    return session, shutdown_event, manager_task


async def get_sharepoint_mcp_tools_async(conversation_id: str) -> List[Any]:
    """Asynchronous entry point to get SharePoint MCP tools via Microsoft Graph."""
    if conversation_id in _sharepoint_mcp_sessions:
        return _sharepoint_mcp_sessions[conversation_id]['tools']

    if not all([MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID]):
        log.warning("[SHAREPOINT_MCP] Incomplete Microsoft Graph credentials, cannot load MCP tools.")
        return []

    server_params = StdioServerParameters(
        command="npx",
        args=["-y", "@modelcontextprotocol/server-sharepoint"],
        env={
            "MICROSOFT_GRAPH_CLIENT_ID": MICROSOFT_CLIENT_ID,
            "MICROSOFT_GRAPH_CLIENT_SECRET": MICROSOFT_CLIENT_SECRET,
            "MICROSOFT_GRAPH_TENANT_ID": MICROSOFT_TENANT_ID,
            "PATH": os.environ.get("PATH", "")
        }
    )

    try:
        log.info(f"[SHAREPOINT_MCP] Initializing SharePoint MCP server for conversation {conversation_id}...")
        session, shutdown_event, manager_task = await _create_mcp_session(server_params)
        tools = await load_mcp_tools(session)

        _sharepoint_mcp_sessions[conversation_id] = {
            "tools": tools,
            "session": session,
            "shutdown_event": shutdown_event,
            "manager_task": manager_task
        }

        log.info(f"[SHAREPOINT_MCP] Loaded {len(tools)} tools from SharePoint MCP server.")
        return list(tools)
    except Exception as e:
        log.error(f"[SHAREPOINT_MCP] Failed to load SharePoint MCP tools: {e}")
        # Ensure background task exits if it started.
        if "shutdown_event" in locals() and "manager_task" in locals():
            shutdown_event.set()
            try:
                await manager_task
            except Exception:
                pass
        return []


def get_sharepoint_mcp_tools(conversation_id: str) -> List[Any]:
    """Synchronous entry point to get SharePoint MCP tools."""
    try:
        # Try to get current event loop
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = None

        if loop and loop.is_running():
            # If event loop is running, use run_coroutine_threadsafe
            # This avoids context manager issues
            return asyncio.run_coroutine_threadsafe(
                get_sharepoint_mcp_tools_async(conversation_id),
                loop
            ).result(timeout=30)
        else:
            # Create new event loop if needed
            return asyncio.run(get_sharepoint_mcp_tools_async(conversation_id))
    except asyncio.TimeoutError:
        log.error(f"[SHAREPOINT_MCP] Timeout loading SharePoint MCP tools for conversation {conversation_id}")
        return []
    except Exception as e:
        log.error(f"[SHAREPOINT_MCP] Error in get_sharepoint_mcp_tools: {e}")
        return []


async def cleanup_sharepoint_mcp_session(conversation_id: str):
    """Clean up SharePoint MCP session resources safely."""
    if conversation_id not in _sharepoint_mcp_sessions:
        return

    info = _sharepoint_mcp_sessions.pop(conversation_id)

    try:
        info["shutdown_event"].set()
        await info["manager_task"]
        log.debug(f"[SHAREPOINT_MCP] Session task closed for conversation {conversation_id}")
    except Exception as e:
        log.error(f"[SHAREPOINT_MCP] Error closing SharePoint MCP session: {e}")

    log.info(f"[SHAREPOINT_MCP] Cleaned up session for conversation {conversation_id}")

