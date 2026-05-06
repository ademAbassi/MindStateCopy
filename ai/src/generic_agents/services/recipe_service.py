# ai/src/generic_agents/services/recipe_service.py
"""
Conditional-rule engine.

Called from chat_service_v2 every time an agent finishes a tool call:
loads the user's enabled AutomationRecipe rows whose trigger_tool matches,
evaluates the condition against the tool output, and dispatches matching
recipes' actions in the background. Best-effort — never breaks the chat.
"""
from __future__ import annotations

import asyncio
import json
import re
import threading
from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.generic_agents.db.models import AutomationRecipe
from ..utils.logger import log
from .scheduler_service import _dispatch_action


# ── Output parsing ──────────────────────────────────────────────────
def _try_parse_json(s: str) -> Any:
    if not s:
        return None
    try:
        return json.loads(s)
    except Exception:
        return None


def _resolve_path(value_root: Any, path: Optional[str], raw_text: str) -> Optional[Any]:
    """Path resolution rules:
        - "$text" / "" / None  → return the raw text output
        - "a.b.c"              → walk dict/list (numeric segments treated as indices)
    """
    if not path or path == "$text":
        return raw_text
    cur: Any = value_root
    if cur is None:
        # If the output isn't valid JSON, falling back to raw text only makes
        # sense for $text — non-text paths can't resolve.
        return None
    for segment in path.split("."):
        if isinstance(cur, dict):
            cur = cur.get(segment)
        elif isinstance(cur, list):
            try:
                cur = cur[int(segment)]
            except (ValueError, IndexError):
                return None
        else:
            return None
        if cur is None:
            return None
    return cur


# ── Condition evaluation ────────────────────────────────────────────
_NUMERIC_OPS = {"gt", "gte", "lt", "lte"}


def _to_number(v: Any) -> Optional[float]:
    try:
        if isinstance(v, bool):
            return None  # avoid bool being treated as int
        return float(v)
    except (TypeError, ValueError):
        return None


def evaluate(operator: str, lhs: Any, rhs: Optional[str]) -> bool:
    op = (operator or "contains").lower()

    if op == "eq":
        return str(lhs) == (rhs or "")
    if op == "neq":
        return str(lhs) != (rhs or "")
    if op == "contains":
        return (rhs or "").lower() in str(lhs or "").lower()
    if op == "regex":
        try:
            return bool(re.search(rhs or "", str(lhs or "")))
        except re.error:
            return False
    if op in _NUMERIC_OPS:
        a = _to_number(lhs)
        b = _to_number(rhs)
        if a is None or b is None:
            return False
        if op == "gt":
            return a > b
        if op == "gte":
            return a >= b
        if op == "lt":
            return a < b
        if op == "lte":
            return a <= b
    return False


# ── Action body templating ──────────────────────────────────────────
_VAR_PAT = re.compile(r"\{\{\s*([a-zA-Z0-9_.\-$]+)\s*\}\}")


def render_action_body(template: Optional[str], parsed_root: Any, raw_text: str, matched: Any) -> str:
    if not template:
        return raw_text or ""
    def _sub(m: re.Match) -> str:
        path = m.group(1)
        if path == "value":
            return str(matched) if matched is not None else ""
        if path == "$text" or path == "tool" or path == "tool.$text":
            return raw_text or ""
        if path.startswith("tool."):
            sub = path[5:]
            v = _resolve_path(parsed_root, sub, raw_text)
            return str(v) if v is not None else ""
        v = _resolve_path(parsed_root, path, raw_text)
        return str(v) if v is not None else ""
    return _VAR_PAT.sub(_sub, template)


# ── Hook entry point ────────────────────────────────────────────────
def evaluate_recipes_for_tool(
    user_id: Optional[str],
    tool_name: str,
    output_str: str,
) -> None:
    """Fire-and-forget: spawn a thread that loads + evaluates + dispatches."""
    if not user_id or not tool_name:
        return

    def _run():
        try:
            asyncio.run(_evaluate_async(user_id, tool_name, output_str))
        except Exception as e:
            log.warning(f"[RECIPES] async loop failed: {e}")

    threading.Thread(target=_run, daemon=True).start()


async def _evaluate_async(user_id: str, tool_name: str, output_str: str) -> None:
    db = SessionLocal()
    try:
        rows = (
            db.query(AutomationRecipe)
              .filter(
                  AutomationRecipe.user_id == user_id,
                  AutomationRecipe.enabled.is_(True),
                  AutomationRecipe.trigger_tool == tool_name,
              )
              .all()
        )
        if not rows:
            return

        parsed = _try_parse_json(output_str)
        for row in rows:
            try:
                lhs = _resolve_path(parsed, row.condition_path, output_str)
                hit = evaluate(row.condition_operator, lhs, row.condition_value)
                if not hit:
                    continue
                body = render_action_body(row.action_template, parsed, output_str, lhs)

                class _Shim:
                    id = row.id
                    name = row.name
                    action_type = row.action_type
                    action_target = row.action_target

                await _dispatch_action(_Shim, body, db)

                row.last_fired_at = datetime.utcnow()
                row.last_status = "success"
                row.last_error = None
                row.fire_count = (row.fire_count or 0) + 1
            except Exception as e:
                log.warning(f"[RECIPES] recipe {row.id} failed: {e}")
                row.last_fired_at = datetime.utcnow()
                row.last_status = "error"
                row.last_error = str(e)[:2000]
        db.commit()
    finally:
        db.close()
