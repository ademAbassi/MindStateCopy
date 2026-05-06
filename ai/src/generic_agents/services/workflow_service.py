# ai/src/generic_agents/services/workflow_service.py
"""
Sequential workflow execution engine (v0.1).

The graph is the same shape React Flow uses on the frontend:
    {
      "nodes": [
        {"id": "n1", "type": "trigger", "data": {...}},
        {"id": "n2", "type": "agent",   "data": {"agent_id": 5, "prompt_template": "..."}},
        {"id": "n3", "type": "condition", "data": {"path": "$last", "operator": "contains", "value": "ok"}},
        {"id": "n4", "type": "end", "data": {}}
      ],
      "edges": [
        {"id": "e1", "source": "n1", "target": "n2"},
        {"id": "e2", "source": "n2", "target": "n3"},
        {"id": "e3", "source": "n3", "target": "n4", "sourceHandle": "true"},
        {"id": "e4", "source": "n3", "target": "n4", "sourceHandle": "false"}
      ]
    }

Execution starts at the unique Trigger node. Each node receives a
shared `context` dict; outputs are stored under the node id and as
`$last`. Condition nodes pick the outgoing edge whose `sourceHandle`
matches "true"/"false". v0.1 is sequential — no parallel branches.
"""
from __future__ import annotations

import asyncio
import threading
import time
import re
from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.generic_agents.db.models import (
    AutomationWorkflow,
    AutomationWorkflowRun,
)
from ai.src.platform_core.db.models import Agent
from ..tools.tool_context import current_conversation_id, current_user_id
from ..utils.logger import log
from .recipe_service import evaluate as eval_op, _resolve_path, _try_parse_json


_VAR_PAT = re.compile(r"\{\{\s*([a-zA-Z0-9_.\-$]+)\s*\}\}")


def _render(template: str, ctx: dict) -> str:
    """Resolve {{node_id.path}} or {{$last}} or {{$last.path}} from ctx."""
    if not template:
        return ""

    def _sub(m: re.Match) -> str:
        ref = m.group(1)
        if ref == "$last":
            return str(ctx.get("$last", ""))
        # node_id or node_id.path or $last.path
        if ref.startswith("$last."):
            base = ctx.get("$last", "")
            sub = ref[len("$last."):]
            parsed = _try_parse_json(str(base))
            v = _resolve_path(parsed, sub, str(base))
            return str(v) if v is not None else ""
        if "." in ref:
            base_id, sub = ref.split(".", 1)
            base = ctx.get(base_id, "")
            parsed = _try_parse_json(str(base))
            v = _resolve_path(parsed, sub, str(base))
            return str(v) if v is not None else ""
        return str(ctx.get(ref, ""))

    return _VAR_PAT.sub(_sub, template)


def _next_node_id(graph: dict, current_id: str, source_handle: Optional[str] = None) -> Optional[str]:
    """Find the next node by following an outgoing edge.
    For condition nodes, we only follow the edge whose sourceHandle matches."""
    for e in graph.get("edges", []):
        if e.get("source") != current_id:
            continue
        if source_handle is not None:
            if e.get("sourceHandle") != source_handle:
                continue
        return e.get("target")
    return None


def _find_trigger(graph: dict) -> Optional[dict]:
    nodes = graph.get("nodes", [])
    for n in nodes:
        t = (n.get("type") or n.get("data", {}).get("type") or "").lower()
        if t == "trigger":
            return n
    # fallback: first node with no incoming edges
    incoming = {e.get("target") for e in graph.get("edges", [])}
    for n in nodes:
        if n["id"] not in incoming:
            return n
    return nodes[0] if nodes else None


# ── Node executors ──────────────────────────────────────────────────
async def _exec_agent(node: dict, ctx: dict, user_id: str, db: Session) -> str:
    data = node.get("data") or {}
    agent_id = data.get("agent_id")
    prompt_template = data.get("prompt_template") or ""
    if not agent_id:
        raise ValueError("Agent node missing agent_id")
    agent = db.get(Agent, int(agent_id))
    if not agent:
        raise ValueError(f"Agent {agent_id} not found")
    prompt = _render(prompt_template, ctx)

    # Reuse the live agent runner from scheduler_service
    from .scheduler_service import _execute_agent
    return await _execute_agent(agent, prompt, user_id)


def _exec_condition(node: dict, ctx: dict) -> bool:
    data = node.get("data") or {}
    path = data.get("path") or "$last"
    operator = data.get("operator") or "contains"
    value = data.get("value") or ""

    if path == "$last":
        lhs: Any = ctx.get("$last", "")
    elif path.startswith("$last."):
        base = ctx.get("$last", "")
        parsed = _try_parse_json(str(base))
        lhs = _resolve_path(parsed, path[len("$last."):], str(base))
    elif "." in path:
        base_id, sub = path.split(".", 1)
        base = ctx.get(base_id, "")
        parsed = _try_parse_json(str(base))
        lhs = _resolve_path(parsed, sub, str(base))
    else:
        lhs = ctx.get(path, "")

    return eval_op(operator, lhs, value)


# ── Public entry points ─────────────────────────────────────────────
async def execute_workflow(workflow_id: int) -> AutomationWorkflowRun:
    """Run a workflow synchronously (await). Returns the persisted run row."""
    db = SessionLocal()
    run_row: Optional[AutomationWorkflowRun] = None
    try:
        wf: Optional[AutomationWorkflow] = db.get(AutomationWorkflow, workflow_id)
        if not wf:
            raise ValueError(f"Workflow {workflow_id} not found")

        run_row = AutomationWorkflowRun(workflow_id=wf.id, status="running", trace=[])
        db.add(run_row)
        db.commit()
        db.refresh(run_row)

        graph = wf.definition or {}
        trace: list[dict] = []
        ctx: dict[str, Any] = {}

        # Push contextvars so any tool call inside an agent records the user
        _ctx_user = current_user_id.set(wf.user_id)
        _ctx_conv = current_conversation_id.set(None)

        try:
            cur = _find_trigger(graph)
            steps = 0
            MAX_STEPS = 50  # cycle guard for v1

            while cur and steps < MAX_STEPS:
                steps += 1
                node_type = (cur.get("type") or cur.get("data", {}).get("type") or "").lower()
                label = cur.get("data", {}).get("label") or node_type
                t0 = time.time()
                step = {"node_id": cur["id"], "type": node_type, "label": label}

                try:
                    if node_type == "trigger":
                        ctx[cur["id"]] = "trigger fired"
                        ctx["$last"] = "trigger fired"
                        step["status"] = "success"
                        step["output"] = "(trigger)"
                        cur = _by_id(graph, _next_node_id(graph, cur["id"]))

                    elif node_type == "agent":
                        out = await _exec_agent(cur, ctx, wf.user_id, db)
                        ctx[cur["id"]] = out
                        ctx["$last"] = out
                        step["status"] = "success"
                        step["output"] = (out or "")[:1500]
                        cur = _by_id(graph, _next_node_id(graph, cur["id"]))

                    elif node_type == "condition":
                        matched = _exec_condition(cur, ctx)
                        step["status"] = "success"
                        step["output"] = f"matched={matched}"
                        cur = _by_id(graph, _next_node_id(graph, cur["id"], "true" if matched else "false"))

                    elif node_type == "end":
                        step["status"] = "success"
                        step["output"] = "(end)"
                        cur = None

                    else:
                        step["status"] = "error"
                        step["output"] = f"Unknown node type: {node_type}"
                        cur = None
                except Exception as e:
                    step["status"] = "error"
                    step["output"] = str(e)[:1500]
                    trace.append(step)
                    raise

                step["ms"] = int((time.time() - t0) * 1000)
                trace.append(step)

            run_row.trace = trace
            run_row.status = "success"
            run_row.finished_at = datetime.utcnow()
            db.commit()

            wf.last_run_at = run_row.finished_at
            wf.last_status = "success"
            wf.last_error = None
            wf.run_count = (wf.run_count or 0) + 1
            db.commit()

        finally:
            current_conversation_id.reset(_ctx_conv)
            current_user_id.reset(_ctx_user)

        return run_row

    except Exception as e:
        log.error(f"[WORKFLOW] Run failed: {e}", exc_info=True)
        if run_row:
            run_row.status = "error"
            run_row.error = str(e)[:2000]
            run_row.finished_at = datetime.utcnow()
            try:
                db.commit()
            except Exception:
                pass
        try:
            wf = db.get(AutomationWorkflow, workflow_id)
            if wf:
                wf.last_run_at = datetime.utcnow()
                wf.last_status = "error"
                wf.last_error = str(e)[:2000]
                db.commit()
        except Exception:
            pass
        return run_row  # may be None on very early failure
    finally:
        db.close()


def _by_id(graph: dict, node_id: Optional[str]) -> Optional[dict]:
    if not node_id:
        return None
    for n in graph.get("nodes", []):
        if n["id"] == node_id:
            return n
    return None


def run_workflow_in_background(workflow_id: int) -> None:
    def _runner():
        try:
            asyncio.run(execute_workflow(workflow_id))
        except Exception as e:
            log.error(f"[WORKFLOW] background runner failed: {e}")
    threading.Thread(target=_runner, daemon=True).start()
