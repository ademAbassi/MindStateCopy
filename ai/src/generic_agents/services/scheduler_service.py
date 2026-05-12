# ai/src/generic_agents/services/scheduler_service.py
"""
Recurring agent runs.

Owns a single APScheduler BackgroundScheduler instance, loads all
enabled ScheduledAgentJob rows at startup, and re-syncs whenever the
CRUD endpoints add / update / delete a job.

For each fired job: runs the target agent with the saved prompt,
captures the final response, then dispatches it to the configured
action target (append message into a conversation, send email, etc.).
"""
from __future__ import annotations

import asyncio
import threading
from datetime import datetime
from typing import Any, Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.generic_agents.db.models import ScheduledAgentJob
from ai.src.platform_core.db.models import Agent
from ..tools.tool_context import current_conversation_id, current_user_id
from ..utils.logger import log


_scheduler: Optional[BackgroundScheduler] = None
_lock = threading.Lock()


def _job_id(job_pk: int) -> str:
    return f"scheduled-agent-{job_pk}"


def _parse_cron(expr: str, tz: Optional[str]) -> CronTrigger:
    return CronTrigger.from_crontab(expr, timezone=tz or "Europe/Paris")


# ── Lifecycle ────────────────────────────────────────────────────────
def start_scheduler() -> None:
    """Initialise + load enabled jobs. Idempotent."""
    global _scheduler
    with _lock:
        if _scheduler is not None:
            return
        _scheduler = BackgroundScheduler(timezone="UTC")
        _scheduler.start()
        log.info("[SCHEDULER] BackgroundScheduler started")
        _bootstrap_jobs()


def shutdown_scheduler() -> None:
    global _scheduler
    with _lock:
        if _scheduler is not None:
            try:
                _scheduler.shutdown(wait=False)
            except Exception:
                pass
            _scheduler = None
            log.info("[SCHEDULER] Shutdown")


def _bootstrap_jobs() -> None:
    db = SessionLocal()
    try:
        rows = db.query(ScheduledAgentJob).filter(ScheduledAgentJob.enabled.is_(True)).all()
        for row in rows:
            try:
                _attach_job(row)
            except Exception as e:
                log.warning(f"[SCHEDULER] Skipped job {row.id}: {e}")
        log.info(f"[SCHEDULER] Bootstrapped {len(rows)} enabled job(s)")
    finally:
        db.close()


# ── Sync helpers (called from CRUD) ──────────────────────────────────
def attach(job: ScheduledAgentJob) -> None:
    if _scheduler is None:
        start_scheduler()
    _attach_job(job)


def detach(job_pk: int) -> None:
    if _scheduler is None:
        return
    try:
        _scheduler.remove_job(_job_id(job_pk))
    except Exception:
        pass


def reattach(job: ScheduledAgentJob) -> None:
    detach(job.id)
    if job.enabled:
        attach(job)


def _attach_job(row: ScheduledAgentJob) -> None:
    if _scheduler is None:
        return
    trigger = _parse_cron(row.cron_expression, row.timezone)
    _scheduler.add_job(
        _run_job_sync,
        trigger=trigger,
        id=_job_id(row.id),
        args=[row.id],
        replace_existing=True,
        misfire_grace_time=60 * 5,
        max_instances=1,
    )
    # Persist next_run_at (for the UI)
    apscheduler_job = _scheduler.get_job(_job_id(row.id))
    if apscheduler_job and apscheduler_job.next_run_time:
        _update_next_run(row.id, apscheduler_job.next_run_time.replace(tzinfo=None))


def _update_next_run(job_pk: int, next_run: Optional[datetime]) -> None:
    db = SessionLocal()
    try:
        row = db.get(ScheduledAgentJob, job_pk)
        if row:
            row.next_run_at = next_run
            db.commit()
    finally:
        db.close()


# ── Job runner (sync wrapper around async logic) ─────────────────────
def _run_job_sync(job_pk: int) -> None:
    """APScheduler callback (runs in worker thread). Bridges to async."""
    try:
        asyncio.run(_run_job_async(job_pk))
    except Exception as e:
        log.error(f"[SCHEDULER] Run failed for job {job_pk}: {e}", exc_info=True)


async def _run_job_async(job_pk: int) -> None:
    db = SessionLocal()
    try:
        row: Optional[ScheduledAgentJob] = db.get(ScheduledAgentJob, job_pk)
        if not row or not row.enabled:
            return

        agent = db.get(Agent, row.agent_id)
        if not agent:
            row.last_status = "error"
            row.last_error = f"Agent {row.agent_id} not found"
            row.last_run_at = datetime.utcnow()
            db.commit()
            return

        log.info(f"[SCHEDULER] Running job #{row.id} ({row.name}) → agent {agent.name}")

        # Render the prompt (very light templating: leave {{vars}} alone for v1)
        prompt = row.prompt_template

        # Push contextvars so any tool the agent uses still records the user
        _ctx_user = current_user_id.set(row.user_id)
        _ctx_conv = current_conversation_id.set(None)

        try:
            response_text = await _execute_agent(agent, prompt, row.user_id)
        finally:
            current_conversation_id.reset(_ctx_conv)
            current_user_id.reset(_ctx_user)

        # Dispatch result
        await _dispatch_action(row, response_text, db)

        row.last_run_at = datetime.utcnow()
        row.last_status = "success"
        row.last_error = None
        row.run_count = (row.run_count or 0) + 1

        # Refresh next_run_at from APScheduler
        if _scheduler is not None:
            apsj = _scheduler.get_job(_job_id(row.id))
            if apsj and apsj.next_run_time:
                row.next_run_at = apsj.next_run_time.replace(tzinfo=None)

        db.commit()
        log.info(f"[SCHEDULER] Job #{row.id} ✓")

    except Exception as e:
        log.error(f"[SCHEDULER] Job {job_pk} crashed: {e}", exc_info=True)
        try:
            row = db.get(ScheduledAgentJob, job_pk)
            if row:
                row.last_run_at = datetime.utcnow()
                row.last_status = "error"
                row.last_error = str(e)[:2000]
                db.commit()
        except Exception:
            pass
    finally:
        db.close()


async def _execute_agent(agent: Agent, prompt: str, user_id: str) -> str:
    """
    Minimal one-shot execution: build a generic agent for the user, send
    the prompt, return the final string response. Uses the same building
    blocks as the live chat (same tools available).
    """
    from .agent import create_generic_agent
    from langchain_core.messages import HumanMessage

    agent_instance = await create_generic_agent(
        model="gpt-4o-mini",
        temperature=agent.temperature or 0.7,
        base_prompt=agent.base_prompt or "",
        streaming=False,
    )

    final_response = ""
    try:
        result = await agent_instance.ainvoke({"messages": [HumanMessage(content=prompt)]})
        # LangGraph returns dict with messages; last AIMessage content is what we want
        msgs = result.get("messages", []) if isinstance(result, dict) else []
        for m in reversed(msgs):
            content = getattr(m, "content", None)
            if content and isinstance(content, str):
                final_response = content
                break
    except Exception as e:
        final_response = f"[Agent run failed: {e}]"

    return final_response


# ── Action dispatchers ───────────────────────────────────────────────
async def _dispatch_action(job: ScheduledAgentJob, content: str, db: Session) -> None:
    """Send the agent's response to wherever the user wanted it."""
    target = job.action_target or {}
    kind = (job.action_type or "conversation").lower()

    if kind == "conversation":
        # Append a system+ai message pair into an existing conversation
        conversation_id = target.get("conversation_id")
        if not conversation_id:
            log.warning(f"[SCHEDULER] Job #{job.id} has no conversation_id target")
            return
        try:
            from .agent import get_chat_history
            from langchain_core.messages import AIMessage, HumanMessage
            history = get_chat_history(conversation_id)
            history.add_message(HumanMessage(
                content=f"[Tâche planifiée — {job.name}]",
                additional_kwargs={"scheduled_job_id": job.id, "hidden_marker": True},
            ))
            history.add_message(AIMessage(content=content or "(empty response)"))
        except Exception as e:
            log.warning(f"[SCHEDULER] Couldn't append to conversation {conversation_id}: {e}")

    elif kind == "email":
        # Reuse the email_tool for send. Lightweight import to avoid cycles.
        try:
            from ..tools.email_tool import send_email_via_outlook  # type: ignore
            to = target.get("to")
            subject = target.get("subject") or f"[MindState] {job.name}"
            if to:
                send_email_via_outlook(to=to, subject=subject, body=content)
        except Exception as e:
            log.warning(f"[SCHEDULER] Email dispatch failed: {e}")

    elif kind == "slack":
        try:
            from ..tools.slack_tool import slack_post_message  # type: ignore
            channel = target.get("channel")
            if channel:
                slack_post_message(channel=channel, message=content)
        except Exception as e:
            log.warning(f"[SCHEDULER] Slack dispatch failed: {e}")

    elif kind == "noop":
        pass  # log only

    else:
        log.info(f"[SCHEDULER] Unknown action_type '{kind}' on job #{job.id}; logging only")


# ── Helper exposed to API: run-now ───────────────────────────────────
def run_now(job_pk: int) -> None:
    """Fire-and-forget immediate run (used by 'Run now' button)."""
    if _scheduler is None:
        start_scheduler()
    threading.Thread(target=_run_job_sync, args=(job_pk,), daemon=True).start()
