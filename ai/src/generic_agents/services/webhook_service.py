# ai/src/generic_agents/services/webhook_service.py
"""
Webhook trigger runner.

The HTTP endpoint hands off a (token, payload, headers) tuple — we resolve
the matching AgentWebhook, render the prompt template with payload/header
variables, run the agent, dispatch the result, and update bookkeeping.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import re
import threading
from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.generic_agents.db.models import AgentWebhook
from ai.src.platform_core.db.models import Agent
from ..tools.tool_context import current_conversation_id, current_user_id
from ..utils.logger import log
from .scheduler_service import _execute_agent, _dispatch_action  # reuse the same agent runner


# ── Prompt templating: {{payload.x.y}} and {{header.X-Foo}} ─────────
_VAR_PAT = re.compile(r"\{\{\s*([a-zA-Z0-9_.\-]+)\s*\}\}")


def _resolve_var(path: str, payload: Any, headers: dict) -> str:
    parts = path.split(".")
    if not parts:
        return ""
    root_kind, *rest = parts
    if root_kind == "payload":
        cur: Any = payload
        for k in rest:
            if isinstance(cur, dict):
                cur = cur.get(k)
            elif isinstance(cur, list):
                try:
                    cur = cur[int(k)]
                except (ValueError, IndexError):
                    return ""
            else:
                return ""
            if cur is None:
                return ""
        return str(cur)
    if root_kind == "header":
        # Headers are case-insensitive. rest = ['X-Foo'] (single token)
        key = "-".join(rest).lower()
        for h, v in headers.items():
            if h.lower() == key:
                return str(v)
    return ""


def render_template(template: str, payload: Any, headers: dict) -> str:
    if not template:
        return ""
    def _sub(m: re.Match) -> str:
        return _resolve_var(m.group(1), payload, headers)
    return _VAR_PAT.sub(_sub, template)


# ── HMAC verification (optional) ─────────────────────────────────────
def verify_signature(secret: str, raw_body: bytes, header_signature: Optional[str]) -> bool:
    if not header_signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    # Accept "sha256=<hex>" or bare hex
    candidate = header_signature.strip()
    if candidate.lower().startswith("sha256="):
        candidate = candidate.split("=", 1)[1]
    return hmac.compare_digest(expected, candidate)


# ── Async run + dispatch ─────────────────────────────────────────────
async def _run_webhook_async(webhook_pk: int, payload: Any, headers: dict) -> Optional[str]:
    db = SessionLocal()
    try:
        wh: Optional[AgentWebhook] = db.get(AgentWebhook, webhook_pk)
        if not wh or not wh.enabled:
            return None

        agent = db.get(Agent, wh.agent_id)
        if not agent:
            wh.last_status = "error"
            wh.last_error = f"Agent {wh.agent_id} not found"
            wh.last_called_at = datetime.utcnow()
            db.commit()
            return None

        prompt = render_template(wh.prompt_template, payload, headers)

        _ctx_user = current_user_id.set(wh.user_id)
        _ctx_conv = current_conversation_id.set(None)
        try:
            response_text = await _execute_agent(agent, prompt, wh.user_id)
        finally:
            current_conversation_id.reset(_ctx_conv)
            current_user_id.reset(_ctx_user)

        # Dispatch via the same shared helper as schedules
        # We hijack a transient dict that quacks like a ScheduledAgentJob
        class _Shim:
            id = wh.id
            name = wh.name
            action_type = wh.action_type
            action_target = wh.action_target
        await _dispatch_action(_Shim, response_text, db)

        wh.last_called_at = datetime.utcnow()
        wh.last_status = "success"
        wh.last_error = None
        wh.call_count = (wh.call_count or 0) + 1
        db.commit()
        return response_text

    except Exception as e:
        log.error(f"[WEBHOOK] Run {webhook_pk} crashed: {e}", exc_info=True)
        try:
            wh = db.get(AgentWebhook, webhook_pk)
            if wh:
                wh.last_called_at = datetime.utcnow()
                wh.last_status = "error"
                wh.last_error = str(e)[:2000]
                db.commit()
        except Exception:
            pass
        return None
    finally:
        db.close()


def run_webhook_in_background(webhook_pk: int, payload: Any, headers: dict) -> None:
    def _runner():
        try:
            asyncio.run(_run_webhook_async(webhook_pk, payload, headers))
        except Exception as e:
            log.error(f"[WEBHOOK] background runner failed: {e}")
    threading.Thread(target=_runner, daemon=True).start()
