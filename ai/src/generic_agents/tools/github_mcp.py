# ai/src/generic_agents/tools/github_mcp.py
import asyncio
import os
from typing import List, Any
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from langchain_mcp_adapters.tools import load_mcp_tools
from langchain_core.tools import BaseTool

from ..utils.logger import log

GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")

# Global storage for MCP sessions to keep them alive
_mcp_sessions = {}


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

async def get_github_mcp_tools_async(conversation_id: str) -> List[Any]:
    """Asynchronous entry point to get GitHub MCP tools."""
    if conversation_id in _mcp_sessions:
        return _mcp_sessions[conversation_id]['tools']

    if not GITHUB_TOKEN:
        log.warning("[GITHUB_MCP] No GITHUB_TOKEN found, cannot load MCP tools.")
        return []

    server_params = StdioServerParameters(
        command="npx",
        args=["-y", "@modelcontextprotocol/server-github"],
        env={
            "GITHUB_PERSONAL_ACCESS_TOKEN": GITHUB_TOKEN,
            "PATH": os.environ.get("PATH", "")
        }
    )

    try:
        log.info(f"[GITHUB_MCP] Initializing GitHub MCP server for conversation {conversation_id}...")
        session, shutdown_event, manager_task = await _create_mcp_session(server_params)
        tools = await load_mcp_tools(session)

        _mcp_sessions[conversation_id] = {
            "tools": tools,
            "session": session,
            "shutdown_event": shutdown_event,
            "manager_task": manager_task
        }
        
        log.info(f"[GITHUB_MCP] Loaded {len(tools)} tools from GitHub MCP server.")
        return list(tools)
    except Exception as e:
        log.error(f"[GITHUB_MCP] Failed to load GitHub MCP tools: {e}")
        if "shutdown_event" in locals() and "manager_task" in locals():
            shutdown_event.set()
            try:
                await manager_task
            except Exception:
                pass
        return []

def get_github_mcp_tools(conversation_id: str) -> List[Any]:
    """Synchronous entry point to get GitHub MCP tools."""
    try:
        # Use existing loop if available (FastAPI runs in a loop)
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = None

        if loop and loop.is_running():
            # If we are in the loop's thread, we can't block with .result().
            # This is a critical fix for deadlocks.
            # However, initializing MCP tools MUST be awaited.
            # If called from a sync context that is actually running in a threadpool 
            # (common for FastAPI sync routes), run_coroutine_threadsafe is okay.
            # But if called from the main thread, we have a problem.
            return asyncio.run_coroutine_threadsafe(get_github_mcp_tools_async(conversation_id), loop).result()
        else:
            return asyncio.run(get_github_mcp_tools_async(conversation_id))
    except Exception as e:
        log.error(f"[GITHUB_MCP] Error in get_github_mcp_tools: {e}")
        return []

async def cleanup_github_mcp_session(conversation_id: str):
    if conversation_id in _mcp_sessions:
        info = _mcp_sessions.pop(conversation_id)
        try:
            info["shutdown_event"].set()
            await info["manager_task"]
            log.info(f"[GITHUB_MCP] Session closed for conversation {conversation_id}")
        except Exception as e:
            log.error(f"[GITHUB_MCP] Error closing GitHub MCP session: {e}")
