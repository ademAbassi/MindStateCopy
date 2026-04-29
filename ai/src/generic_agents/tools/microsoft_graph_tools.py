# ai/src/generic_agents/tools/microsoft_graph_tools.py
"""
Native LangChain tools for Microsoft Graph using the user's delegated
access token (stored on UserProfileModel after the OAuth flow).

Replaces the broken `@modelcontextprotocol/server-microsoft-graph` MCP
loader, which depends on a non-existent npm package and uses app-level
credentials instead of the per-user delegated token.

Tools added:
  • read_outlook_inbox(limit)
  • search_outlook_messages(query, limit)
  • list_recent_teams_chats(limit)
  • read_teams_chat_messages(chat_id, limit)
  • search_sharepoint_files(query, limit)

All tools call `get_valid_access_token(db, user_id)` so an expired
access_token is auto-refreshed using the refresh_token. If the user
hasn't connected M365, tools return a clear "not connected" message.
"""
import asyncio
from contextvars import ContextVar
from typing import Any, Dict, List, Optional

import requests
from langchain_core.tools import tool

from ai.src.data.db import SessionLocal
from ai.src.platform_core.services.microsoft_oauth import get_valid_access_token

from ..utils.logger import log

GRAPH = "https://graph.microsoft.com/v1.0"

# Set per request by chat_service before invoking the agent so each tool
# call knows which user it's acting on behalf of.
_user_id_ctx: ContextVar[Optional[str]] = ContextVar("ms_graph_user_id", default=None)


def set_graph_user_context(user_id: Optional[str]) -> None:
    """Bind the current request's user_id so Graph tools can fetch their token."""
    _user_id_ctx.set(user_id)


def _current_user_id() -> Optional[str]:
    return _user_id_ctx.get()


def _get_token_sync() -> Optional[str]:
    """Sync wrapper to fetch a valid access token for the current user."""
    user_id = _current_user_id()
    if not user_id:
        return None
    db = SessionLocal()
    try:
        # get_valid_access_token is async — drive it from a sync tool.
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = None
        if loop and loop.is_running():
            # Inside an existing event loop: schedule and wait.
            future = asyncio.run_coroutine_threadsafe(
                get_valid_access_token(db, user_id), loop
            )
            return future.result(timeout=20)
        return asyncio.run(get_valid_access_token(db, user_id))
    except Exception as e:
        log.warning(f"[MS_GRAPH_TOOLS] Could not fetch access token: {e}")
        return None
    finally:
        db.close()


def _graph_get(path: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """GET wrapper that returns parsed JSON or raises a helpful error."""
    token = _get_token_sync()
    if not token:
        raise RuntimeError(
            "Microsoft 365 is not connected (or the token expired and could "
            "not be refreshed). Ask the user to reconnect from their profile."
        )
    url = f"{GRAPH}{path}" if path.startswith("/") else f"{GRAPH}/{path}"
    resp = requests.get(
        url,
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        params=params or {},
        timeout=30,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"Graph {url} returned {resp.status_code}: {resp.text[:300]}")
    return resp.json()


# ─── Outlook ─────────────────────────────────────────────────────────────

@tool
def read_outlook_inbox(limit: int = 10) -> str:
    """
    Read the user's most recent Outlook emails (newest first).
    Returns a concise summary — sender, subject, received time, preview.
    Use when the user asks to read/check/list their emails or inbox.
    """
    limit = max(1, min(int(limit or 10), 50))
    try:
        data = _graph_get(
            "/me/messages",
            params={
                "$top": limit,
                "$orderby": "receivedDateTime desc",
                "$select": "subject,from,receivedDateTime,bodyPreview,isRead,webLink",
            },
        )
    except Exception as e:
        return f"Could not read inbox: {e}"

    items = data.get("value", []) or []
    if not items:
        return "Your inbox is empty."

    lines = [f"Your {len(items)} most recent emails:\n"]
    for i, m in enumerate(items, 1):
        sender = (m.get("from", {}).get("emailAddress", {}) or {})
        sender_name = sender.get("name") or sender.get("address") or "Unknown"
        sender_addr = sender.get("address") or ""
        subject = m.get("subject") or "(no subject)"
        received = (m.get("receivedDateTime") or "")[:16].replace("T", " ")
        preview = (m.get("bodyPreview") or "").strip().replace("\r", " ").replace("\n", " ")[:160]
        unread = " (unread)" if not m.get("isRead") else ""
        lines.append(
            f"{i}. {received} — **{sender_name}** <{sender_addr}>{unread}\n"
            f"   Subject: {subject}\n"
            f"   {preview}"
        )
    return "\n".join(lines)


@tool
def search_outlook_messages(query: str, limit: int = 10) -> str:
    """
    Search the user's Outlook mailbox for messages matching a query string.
    The query can be a sender name, subject keyword, or any free text.
    """
    limit = max(1, min(int(limit or 10), 50))
    try:
        data = _graph_get(
            "/me/messages",
            params={
                "$search": f'"{query}"',
                "$top": limit,
                "$select": "subject,from,receivedDateTime,bodyPreview",
            },
        )
    except Exception as e:
        return f"Could not search inbox: {e}"

    items = data.get("value", []) or []
    if not items:
        return f"No emails found matching '{query}'."

    lines = [f"Found {len(items)} email(s) matching '{query}':\n"]
    for i, m in enumerate(items, 1):
        sender = (m.get("from", {}).get("emailAddress", {}) or {})
        lines.append(
            f"{i}. {(m.get('receivedDateTime') or '')[:16].replace('T', ' ')} — "
            f"{sender.get('name') or sender.get('address') or 'Unknown'}\n"
            f"   Subject: {m.get('subject') or '(no subject)'}\n"
            f"   {(m.get('bodyPreview') or '').strip()[:160]}"
        )
    return "\n".join(lines)


# ─── Teams ───────────────────────────────────────────────────────────────

@tool
def list_recent_teams_chats(limit: int = 10) -> str:
    """
    List the user's most recent Microsoft Teams 1-on-1 and group chats.
    Returns chat IDs, topic/participants, and last activity time so you
    can call read_teams_chat_messages with the right chat_id afterwards.
    """
    limit = max(1, min(int(limit or 10), 30))
    try:
        data = _graph_get(
            "/me/chats",
            params={
                "$top": limit,
                "$orderby": "lastMessagePreview/createdDateTime desc",
                "$expand": "members,lastMessagePreview",
            },
        )
    except Exception as e:
        return f"Could not list Teams chats: {e}"

    items = data.get("value", []) or []
    if not items:
        return "No recent Teams chats."

    lines = [f"Your {len(items)} most recent Teams chats:\n"]
    for i, c in enumerate(items, 1):
        topic = c.get("topic") or ""
        members = ", ".join(
            m.get("displayName", "?") for m in (c.get("members") or [])[:5]
        ) or "(no members visible)"
        last = c.get("lastMessagePreview", {}) or {}
        last_at = (last.get("createdDateTime") or "")[:16].replace("T", " ")
        last_from = ((last.get("from", {}) or {}).get("user", {}) or {}).get("displayName") or "?"
        last_body = (last.get("body", {}) or {}).get("content", "")
        # Plain-text-ish preview (strip basic HTML)
        last_body = last_body.replace("<p>", "").replace("</p>", " ").replace("<br>", " ")[:140]
        label = topic or members
        lines.append(
            f"{i}. {last_at} — **{label}** [chat_id: {c.get('id')}]\n"
            f"   Last msg from {last_from}: {last_body}"
        )
    return "\n".join(lines)


@tool
def read_teams_chat_messages(chat_id: str, limit: int = 20) -> str:
    """
    Read the last N messages of a specific Teams chat. Get chat_id from
    list_recent_teams_chats first.
    """
    if not chat_id:
        return "chat_id is required. Call list_recent_teams_chats first."
    limit = max(1, min(int(limit or 20), 50))
    try:
        data = _graph_get(f"/me/chats/{chat_id}/messages", params={"$top": limit})
    except Exception as e:
        return f"Could not read Teams chat: {e}"

    items = list(reversed(data.get("value", []) or []))
    if not items:
        return "No messages in this chat."

    lines = [f"Last {len(items)} messages:\n"]
    for m in items:
        when = (m.get("createdDateTime") or "")[:16].replace("T", " ")
        sender = ((m.get("from", {}) or {}).get("user", {}) or {}).get("displayName") or "System"
        body = (m.get("body", {}) or {}).get("content", "")
        body = body.replace("<p>", "").replace("</p>", " ").replace("<br>", " ").strip()[:240]
        lines.append(f"[{when}] {sender}: {body}")
    return "\n".join(lines)


# ─── SharePoint / OneDrive ──────────────────────────────────────────────

@tool
def search_sharepoint_files(query: str, limit: int = 10) -> str:
    """
    Search the user's OneDrive and accessible SharePoint files.
    Returns file names, last modified, and webUrl links.
    """
    limit = max(1, min(int(limit or 10), 30))
    safe_q = query.replace("'", "''")
    try:
        data = _graph_get(
            f"/me/drive/root/search(q='{safe_q}')",
            params={"$top": limit, "$select": "name,lastModifiedDateTime,size,webUrl,parentReference"},
        )
    except Exception as e:
        return f"Could not search files: {e}"

    items = data.get("value", []) or []
    if not items:
        return f"No files found matching '{query}'."

    lines = [f"Found {len(items)} file(s) matching '{query}':\n"]
    for i, f in enumerate(items, 1):
        when = (f.get("lastModifiedDateTime") or "")[:16].replace("T", " ")
        path = (f.get("parentReference", {}) or {}).get("path", "")
        size_kb = round((f.get("size") or 0) / 1024)
        lines.append(
            f"{i}. {f.get('name')} ({size_kb} KB, modified {when})\n"
            f"   Path: {path}\n"
            f"   {f.get('webUrl', '')}"
        )
    return "\n".join(lines)


# Convenience export — what the agent service will load when M365 is connected.
MICROSOFT_GRAPH_TOOLS = [
    read_outlook_inbox,
    search_outlook_messages,
    list_recent_teams_chats,
    read_teams_chat_messages,
    search_sharepoint_files,
]
