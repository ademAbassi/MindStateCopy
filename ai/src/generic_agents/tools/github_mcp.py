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
        client_context = stdio_client(server_params)
        read, write = await client_context.__aenter__()
        
        session_context = ClientSession(read, write)
        session = await session_context.__aenter__()
        await session.initialize()

        tools = await load_mcp_tools(session)
        
        _mcp_sessions[conversation_id] = {
            "tools": tools,
            "session": session,
            "client_context": client_context,
            "session_context": session_context
        }
        
        log.info(f"[GITHUB_MCP] Loaded {len(tools)} tools from GitHub MCP server.")
        return list(tools)
    except Exception as e:
        log.error(f"[GITHUB_MCP] Failed to load GitHub MCP tools: {e}")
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
            # Safely exit contexts
            if "session_context" in info:
                await info["session_context"].__aexit__(None, None, None)
            if "client_context" in info:
                await info["client_context"].__aexit__(None, None, None)
            log.info(f"[GITHUB_MCP] Session closed for conversation {conversation_id}")
        except Exception as e:
            log.error(f"[GITHUB_MCP] Error closing GitHub MCP session: {e}")
