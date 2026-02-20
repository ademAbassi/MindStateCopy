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

    client_context = None
    session_context = None

    try:
        log.info(f"[TEAMS_MCP] Initializing Teams MCP server for conversation {conversation_id}...")

        # Use context manager properly to avoid task context issues
        client_context = stdio_client(server_params)
        read, write = await client_context.__aenter__()

        try:
            session_context = ClientSession(read, write)
            session = await session_context.__aenter__()

            try:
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
                log.error(f"[TEAMS_MCP] Error initializing session or loading tools: {e}")
                # Clean up session context on error
                try:
                    await session_context.__aexit__(None, None, None)
                except Exception as cleanup_err:
                    log.error(f"[TEAMS_MCP] Error cleaning up session context: {cleanup_err}")
                raise
        except Exception as e:
            log.error(f"[TEAMS_MCP] Error creating session: {e}")
            # Clean up client context on error
            try:
                await client_context.__aexit__(None, None, None)
            except Exception as cleanup_err:
                log.error(f"[TEAMS_MCP] Error cleaning up client context: {cleanup_err}")
            raise

    except Exception as e:
        log.error(f"[TEAMS_MCP] Failed to load Teams MCP tools: {e}")
        return []

def get_teams_mcp_tools(conversation_id: str) -> List[Any]:
    """Synchronous entry point to get Teams MCP tools."""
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
                get_teams_mcp_tools_async(conversation_id),
                loop
            ).result(timeout=30)
        else:
            # Create new event loop if needed
            return asyncio.run(get_teams_mcp_tools_async(conversation_id))
    except asyncio.TimeoutError:
        log.error(f"[TEAMS_MCP] Timeout loading Teams MCP tools for conversation {conversation_id}")
        return []
    except Exception as e:
        log.error(f"[TEAMS_MCP] Error in get_teams_mcp_tools: {e}")
        return []

async def cleanup_teams_mcp_session(conversation_id: str):
    """Clean up Teams MCP session resources safely."""
    if conversation_id not in _teams_mcp_sessions:
        return

    info = _teams_mcp_sessions.pop(conversation_id)

    # Clean up in reverse order (LIFO)
    errors = []

    # Close session first
    if "session_context" in info:
        try:
            await info["session_context"].__aexit__(None, None, None)
            log.debug(f"[TEAMS_MCP] Session context closed for conversation {conversation_id}")
        except Exception as e:
            errors.append(f"Session context error: {e}")
            log.error(f"[TEAMS_MCP] Error closing session context: {e}")

    # Close client context second
    if "client_context" in info:
        try:
            await info["client_context"].__aexit__(None, None, None)
            log.debug(f"[TEAMS_MCP] Client context closed for conversation {conversation_id}")
        except Exception as e:
            errors.append(f"Client context error: {e}")
            log.error(f"[TEAMS_MCP] Error closing client context: {e}")

    if not errors:
        log.info(f"[TEAMS_MCP] Session cleaned up for conversation {conversation_id}")
    else:
        log.warning(f"[TEAMS_MCP] Session cleanup completed with errors for {conversation_id}: {errors}")

