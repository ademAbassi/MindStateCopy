# ai/src/generic_agents/services/team_runner.py
"""
Agent Team Runner — real multi-agent orchestration.

Given an AgentTeam and a user message, this runner:
  1. Builds a DAG from `agent_team_members` (nodes) and
     `agent_team_connections` (edges)
  2. Executes members level by level using `execution_order` for ordering
     and asyncio.gather for intra-level parallelism
  3. Streams NDJSON events so the chat UI can render a live trace:
        team_run_started        — run created, graph snapshot
        node_started            — a member starts running
        node_token              — live LLM token for that member
        node_finished           — member completed with its full output
        node_error              — member failed
        edge_traversed          — context piped from one node to another
        team_run_finished       — run done (final response = output of "final" node)
        team_run_error          — aborted

Persistence: every run is recorded in `agent_team_runs` with one row per
member in `agent_team_run_steps` (input/output/tokens/latency/error). The
GET /agent-teams/{id}/runs and /runs/{run_id} endpoints expose the trace.

Context propagation: a member's input is the user message + the outputs of
its **upstream connected** members (per `agent_team_connections`). If the
graph has no edges, we fall back to "outputs of all previous levels" so a
team built without wiring still produces a coherent pipeline.

Streaming policy: tokens from EVERY member are emitted as `node_token`
events so the trace panel can show live progress. The frontend renders
the chat's main bubble using only the tokens of the "final" node (the
highest execution_order with the most incoming edges; tie-break by id).
"""
from __future__ import annotations

import asyncio
import json
import time
from datetime import datetime
from typing import AsyncIterator, Optional
from uuid import uuid4

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import (
    Agent,
    AgentTeam,
    AgentTeamConnection,
    AgentTeamMember,
    AgentTeamRun,
    AgentTeamRunStep,
)
from ..utils.logger import log
from .chat_service_v2 import (
    _emit,
    _extract_usage,
    _record_llm_usage,
    create_agent_instance,
)
from ..services.agent import get_chat_history


def should_use_team_runner(db: Session, team_id: int) -> bool:
    """Return True when the team has >1 distinct member — i.e. real orchestration."""
    team = db.get(AgentTeam, team_id)
    if not team:
        return False
    members = team.members or []
    return len({m.agent_id for m in members}) > 1


# ────────────────────────────── Graph helpers ──────────────────────────────


def _load_graph(db: Session, team_id: int) -> tuple[
    Optional[AgentTeam],
    list[AgentTeamMember],
    dict[int, list[int]],  # member_id -> list of upstream member_ids
    dict[int, list[int]],  # member_id -> list of downstream member_ids
]:
    team = db.get(AgentTeam, team_id)
    if not team:
        return None, [], {}, {}

    members = sorted(
        team.members or [],
        key=lambda m: (m.execution_order or 0, m.id),
    )

    upstream: dict[int, list[int]] = {m.id: [] for m in members}
    downstream: dict[int, list[int]] = {m.id: [] for m in members}
    for c in team.connections or []:
        if c.from_member_id in downstream and c.to_member_id in upstream:
            downstream[c.from_member_id].append(c.to_member_id)
            upstream[c.to_member_id].append(c.from_member_id)

    return team, members, upstream, downstream


def _group_by_level(members: list[AgentTeamMember]) -> list[list[AgentTeamMember]]:
    """Group members by execution_order (same order = same level → run in parallel)."""
    levels: dict[int, list[AgentTeamMember]] = {}
    for m in members:
        levels.setdefault(m.execution_order or 0, []).append(m)
    return [levels[k] for k in sorted(levels.keys())]


def _pick_final_member(
    members: list[AgentTeamMember],
    upstream: dict[int, list[int]],
) -> Optional[AgentTeamMember]:
    if not members:
        return None
    max_order = max((m.execution_order or 0) for m in members)
    candidates = [m for m in members if (m.execution_order or 0) == max_order]
    candidates.sort(key=lambda m: (-len(upstream.get(m.id, [])), m.id))
    return candidates[0]


# ────────────────────────────── Prompt building ────────────────────────────


def _build_member_context(
    user_message: str,
    member: AgentTeamMember,
    upstream_ids: list[int],
    prior_outputs: dict[int, str],
    member_index: dict[int, AgentTeamMember],
    agent_index: dict[int, Agent],
    fallback_all_previous: bool,
    history: Optional[list[BaseMessage]] = None,
) -> list[BaseMessage]:
    """
    Build the message list passed to one member's astream_events call.

    Order:
      1. conversation history (so the agent has multi-turn context — without
         this, a follow-up like "pdf" looks like a brand-new orphan request)
      2. [SystemMessage] upstream agent outputs from this turn
      3. [SystemMessage] this member's role hint (if set)
      4. [HumanMessage] the current user turn
    """
    ctx: list[BaseMessage] = []

    if history:
        ctx.extend(history)

    upstream_ids = list(upstream_ids)
    if not upstream_ids and fallback_all_previous:
        upstream_ids = [
            mid for mid in prior_outputs.keys()
            if mid != member.id and prior_outputs.get(mid)
        ]

    if upstream_ids:
        blocks: list[str] = ["[UPSTREAM AGENT OUTPUTS]"]
        for uid in upstream_ids:
            output = prior_outputs.get(uid)
            if not output:
                continue
            um = member_index.get(uid)
            ua = agent_index.get(um.agent_id) if um else None
            name = ua.name if ua else f"agent#{uid}"
            role = (um.role if um and um.role else "").strip()
            header = f"--- {name}" + (f" ({role})" if role else "") + " ---"
            blocks.append(header)
            blocks.append(output.strip())
        if len(blocks) > 1:
            ctx.append(SystemMessage(content="\n".join(blocks)))

    if member.role:
        ctx.append(SystemMessage(
            content=f"Your role in this team: {member.role.strip()}"
        ))

    ctx.append(HumanMessage(content=user_message))
    return ctx


# ────────────────────────────── Run executor ───────────────────────────────


async def _run_member_to_queue(
    *,
    agent_instance,
    ctx: list[BaseMessage],
    member_id: int,
    queue: "asyncio.Queue[dict]",
) -> None:
    """
    Stream one member's tokens into a shared asyncio.Queue so the main
    orchestrator loop can interleave events from all parallel members
    in real time (instead of waiting for each task to finish and then
    flushing its tokens in a burst).
    """
    full = ""
    in_t = 0
    out_t = 0
    try:
        async for event in agent_instance.astream_events({"messages": ctx}, version="v2"):
            kind = event.get("event")
            if kind == "on_chat_model_stream":
                chunk = event.get("data", {}).get("chunk")
                if chunk and getattr(chunk, "content", None):
                    content = chunk.content
                    if isinstance(content, list):
                        text = "".join(
                            block.get("text", "") if isinstance(block, dict) else str(block)
                            for block in content
                        )
                    else:
                        text = content
                    if text:
                        full += text
                        await queue.put({
                            "_kind": "token",
                            "member_id": member_id,
                            "content": text,
                        })
            elif kind == "on_chat_model_end":
                output_msg = event.get("data", {}).get("output")
                i, o = _extract_usage(output_msg)
                in_t += i
                out_t += o
        await queue.put({
            "_kind": "done",
            "member_id": member_id,
            "full": full,
            "in_tokens": in_t,
            "out_tokens": out_t,
        })
    except Exception as exc:
        await queue.put({
            "_kind": "error",
            "member_id": member_id,
            "error": str(exc),
        })


async def run_team(
    *,
    team_id: int,
    conversation_id: str,
    user_id: str,
    user_message: str,
    model: str,
    db: Session,
    sender_info: Optional[dict] = None,
    history: Optional[list[BaseMessage]] = None,
) -> AsyncIterator[str]:
    """
    Async generator that orchestrates a team run and yields NDJSON lines.

    The final node's full output is also returned to the caller (caller
    should persist it to the conversation chat history). To pass that
    value back without breaking the generator contract, we emit it as
    part of the `team_run_finished` event AND in a final `__final__`
    sentinel dict — see chat.py for the consumer side.
    """
    run_started = time.time()
    log.info(f"[TEAM_RUN] team={team_id} user={user_id} conv={conversation_id}")

    team, members, upstream, downstream = _load_graph(db, team_id)
    if not team or not members:
        yield _emit({"type": "team_run_error", "message": "Team has no members"})
        return

    # Resolve agents up front so we don't refetch during the run.
    agent_index: dict[int, Agent] = {}
    for m in members:
        a = db.get(Agent, m.agent_id)
        if a:
            agent_index[m.agent_id] = a

    member_index: dict[int, AgentTeamMember] = {m.id: m for m in members}
    levels = _group_by_level(members)
    final_member = _pick_final_member(members, upstream)
    has_any_edges = any(len(v) for v in upstream.values())

    # Create the run row + steps.
    run = AgentTeamRun(
        id=str(uuid4()),
        team_id=team.id,
        conversation_id=conversation_id,
        user_id=user_id,
        user_message=user_message[:8000] if user_message else None,
        status="running",
        started_at=datetime.utcnow(),
    )
    db.add(run)
    db.flush()
    step_row_by_member: dict[int, AgentTeamRunStep] = {}
    for m in members:
        a = agent_index.get(m.agent_id)
        step = AgentTeamRunStep(
            run_id=run.id,
            member_id=m.id,
            agent_id=m.agent_id,
            agent_name=a.name if a else None,
            role=m.role,
            execution_order=m.execution_order,
            status="pending",
        )
        db.add(step)
        step_row_by_member[m.id] = step
    db.commit()

    # Build the public graph snapshot for the frontend.
    graph_snapshot = {
        "run_id": run.id,
        "team_id": team.id,
        "team_name": team.name,
        "final_member_id": final_member.id if final_member else None,
        "nodes": [
            {
                "member_id": m.id,
                "agent_id": m.agent_id,
                "agent_name": agent_index.get(m.agent_id).name if agent_index.get(m.agent_id) else None,
                "role": m.role,
                "execution_order": m.execution_order,
                "position_x": m.position_x,
                "position_y": m.position_y,
                "is_final": (final_member is not None and m.id == final_member.id),
            }
            for m in members
        ],
        "edges": [
            {"from_member_id": fid, "to_member_id": tid}
            for fid, tos in downstream.items()
            for tid in tos
        ],
    }

    yield _emit({"type": "team_run_started", **graph_snapshot})

    prior_outputs: dict[int, str] = {}
    total_in = 0
    total_out = 0

    try:
        for level in levels:
            # Build context + agent_instance for each member; spawn one task
            # per member that pushes its tokens into a shared queue. We then
            # drain the queue so the orchestrator yields token / done / error
            # events from all members in REAL TIME — instead of waiting for
            # each task to finish and dumping its tokens in a burst.
            queue: "asyncio.Queue[dict]" = asyncio.Queue()
            tasks_running: dict[int, asyncio.Task] = {}
            member_start_t: dict[int, float] = {}

            for m in level:
                agent_obj = agent_index.get(m.agent_id)
                if not agent_obj:
                    log.warning(f"[TEAM_RUN] member {m.id} has no agent — skipping")
                    step = step_row_by_member[m.id]
                    step.status = "skipped"
                    step.finished_at = datetime.utcnow()
                    db.add(step)
                    continue

                ctx = _build_member_context(
                    user_message=user_message,
                    member=m,
                    upstream_ids=upstream.get(m.id, []),
                    prior_outputs=prior_outputs,
                    member_index=member_index,
                    agent_index=agent_index,
                    fallback_all_previous=not has_any_edges,
                    history=history,
                )

                yield _emit({
                    "type": "node_started",
                    "run_id": run.id,
                    "member_id": m.id,
                    "agent_name": agent_obj.name,
                    "role": m.role,
                    "is_final": (final_member is not None and m.id == final_member.id),
                })
                for uid in upstream.get(m.id, []):
                    if uid in prior_outputs:
                        yield _emit({
                            "type": "edge_traversed",
                            "run_id": run.id,
                            "from_member_id": uid,
                            "to_member_id": m.id,
                        })

                step = step_row_by_member[m.id]
                step.status = "running"
                step.started_at = datetime.utcnow()
                step.input = "\n\n".join(
                    msg.content if isinstance(msg.content, str) else json.dumps(msg.content)
                    for msg in ctx
                )[:16000]
                db.add(step)
                db.flush()

                agent_instance = await create_agent_instance(
                    agent=agent_obj,
                    model=model,
                    conversation_id=conversation_id,
                    enable_web_search=False,
                    enable_code_interpreter=False,
                    db=db,
                    streaming=True,
                    sender_info=sender_info,
                )

                member_start_t[m.id] = time.time()
                task = asyncio.create_task(_run_member_to_queue(
                    agent_instance=agent_instance,
                    ctx=ctx,
                    member_id=m.id,
                    queue=queue,
                ))
                tasks_running[m.id] = task

            # Drain the queue until every running task has signalled done/error.
            remaining = len(tasks_running)
            while remaining > 0:
                item = await queue.get()
                kind = item.get("_kind")

                if kind == "token":
                    yield _emit({
                        "type": "node_token",
                        "run_id": run.id,
                        "member_id": item["member_id"],
                        "content": item["content"],
                    })

                elif kind == "done":
                    m_id = item["member_id"]
                    full = item["full"] or ""
                    in_t = int(item["in_tokens"] or 0)
                    out_t = int(item["out_tokens"] or 0)
                    prior_outputs[m_id] = full
                    total_in += in_t
                    total_out += out_t

                    step = step_row_by_member[m_id]
                    step.status = "success"
                    step.output = full[:16000]
                    step.input_tokens = in_t
                    step.output_tokens = out_t
                    step.latency_ms = int((time.time() - member_start_t.get(m_id, time.time())) * 1000)
                    step.finished_at = datetime.utcnow()
                    db.add(step)
                    db.commit()

                    yield _emit({
                        "type": "node_finished",
                        "run_id": run.id,
                        "member_id": m_id,
                        "output": full,
                        "input_tokens": in_t,
                        "output_tokens": out_t,
                        "latency_ms": step.latency_ms,
                        "is_final": (final_member is not None and m_id == final_member.id),
                    })
                    remaining -= 1

                elif kind == "error":
                    m_id = item["member_id"]
                    err_msg = item.get("error") or "unknown error"
                    log.error(f"[TEAM_RUN] member {m_id} failed: {err_msg}")
                    step = step_row_by_member[m_id]
                    step.status = "error"
                    step.error = err_msg[:4000]
                    step.latency_ms = int((time.time() - member_start_t.get(m_id, time.time())) * 1000)
                    step.finished_at = datetime.utcnow()
                    db.add(step)
                    db.commit()
                    yield _emit({
                        "type": "node_error",
                        "run_id": run.id,
                        "member_id": m_id,
                        "message": err_msg,
                    })
                    # Cancel remaining tasks so we don't leak background work.
                    for other_id, other_task in tasks_running.items():
                        if other_id != m_id and not other_task.done():
                            other_task.cancel()
                    raise RuntimeError(f"member {m_id} failed: {err_msg}")

        # Wrap up.
        final_output = prior_outputs.get(final_member.id, "") if final_member else ""
        run.status = "success"
        run.total_input_tokens = total_in
        run.total_output_tokens = total_out
        run.finished_at = datetime.utcnow()
        db.add(run)
        db.commit()

        yield _emit({
            "type": "team_run_finished",
            "run_id": run.id,
            "final_member_id": final_member.id if final_member else None,
            "final_output": final_output,
            "total_input_tokens": total_in,
            "total_output_tokens": total_out,
            "duration_ms": int((time.time() - run_started) * 1000),
        })

        _record_llm_usage(db, user_id, model, total_in, total_out, "team")

        # Sentinel for the caller — non-JSON, recognized by chat.py.
        yield "__FINAL__:" + json.dumps({"final_output": final_output}) + "\n"

    except Exception as exc:
        log.error(f"[TEAM_RUN] aborted: {exc}")
        run.status = "error"
        run.error = str(exc)[:4000]
        run.finished_at = datetime.utcnow()
        db.add(run)
        db.commit()
        yield _emit({"type": "team_run_error", "run_id": run.id, "message": str(exc)})


# ────────────────────────────── Chat-integrated wrapper ────────────────────


async def stream_team_chat(
    *,
    team_id: int,
    conversation_id: str,
    user_id: str,
    user_message: str,
    model: str,
    db: Session,
    sender_info: Optional[dict] = None,
) -> AsyncIterator[str]:
    """
    Generator used directly by the /chat routes when a team is tagged.

    Persists the user message to chat_history before the run, captures
    the final agent's output from the `__FINAL__` sentinel emitted by
    `run_team`, then persists it as the assistant reply.

    Also emits a leading `team_chat_start` event so the frontend can
    immediately switch to team-run UI mode while waiting for the
    orchestrator to spin up.
    """
    chat_history = get_chat_history(conversation_id)
    # Snapshot prior turns BEFORE persisting the new user message, so the
    # team sees the conversation context without doubling the current input.
    # Without this each agent saw a single orphan HumanMessage and follow-ups
    # like "pdf" lost their reference to the previous answer.
    prior_history: list[BaseMessage] = list(chat_history.messages)
    chat_history.add_user_message(user_message)

    yield _emit({"type": "team_chat_start", "team_id": team_id})

    final_output = ""
    try:
        async for line in run_team(
            team_id=team_id,
            conversation_id=conversation_id,
            user_id=user_id,
            user_message=user_message,
            model=model,
            db=db,
            sender_info=sender_info,
            history=prior_history,
        ):
            if isinstance(line, str) and line.startswith("__FINAL__:"):
                try:
                    payload = json.loads(line[len("__FINAL__:"):])
                    final_output = payload.get("final_output", "") or ""
                except Exception:
                    pass
                continue
            yield line
    except Exception as exc:
        log.error(f"[TEAM_CHAT] error: {exc}")
        yield _emit({"type": "error", "message": str(exc)})

    if final_output:
        chat_history.add_ai_message(final_output)

    yield _emit({"type": "done"})
