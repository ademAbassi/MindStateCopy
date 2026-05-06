# ai/src/generic_agents/api/routes/automations.py
"""
User-scoped automation endpoints.

  /automations/schedules            — CRUD on cron-scheduled agent jobs
  /automations/schedules/{id}/run   — fire-and-forget immediate run

Webhooks (B), recipes (C) and visual workflows (D) will plug onto this
prefix in subsequent iterations.
"""
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, validator
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import ScheduledAgentJob
from ai.src.platform_core.db.models import Agent
from ...services.scheduler_service import attach, detach, reattach, run_now


router = APIRouter(prefix="/automations", tags=["Automations"])


def _current_user_id(request: Request) -> str:
    parsed = getattr(request.state, "user", None) or {}
    uid = parsed.get("user_id") or parsed.get("sub")
    if not uid:
        raise HTTPException(401, "Not authenticated")
    return uid


# ── Schemas ──────────────────────────────────────────────────────────
class ScheduleCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    agent_id: int
    cron_expression: str = Field(..., min_length=5, max_length=120)
    timezone: Optional[str] = "Europe/Paris"
    prompt_template: str = Field(..., min_length=1)
    action_type: str = Field("conversation", pattern="^(conversation|email|slack|teams|webhook|noop)$")
    action_target: Optional[dict] = None
    enabled: bool = True

    @validator("cron_expression")
    def _validate_cron(cls, v):
        from apscheduler.triggers.cron import CronTrigger
        try:
            CronTrigger.from_crontab(v)
        except Exception as e:
            raise ValueError(f"Invalid cron expression: {e}")
        return v


class ScheduleUpdate(BaseModel):
    name: Optional[str] = None
    cron_expression: Optional[str] = None
    timezone: Optional[str] = None
    prompt_template: Optional[str] = None
    action_type: Optional[str] = None
    action_target: Optional[dict] = None
    enabled: Optional[bool] = None

    @validator("cron_expression")
    def _validate_cron(cls, v):
        if v is None:
            return v
        from apscheduler.triggers.cron import CronTrigger
        try:
            CronTrigger.from_crontab(v)
        except Exception as e:
            raise ValueError(f"Invalid cron expression: {e}")
        return v


def _serialize(row: ScheduledAgentJob, agent_name: Optional[str] = None) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "user_id": row.user_id,
        "client_id": row.client_id,
        "agent_id": row.agent_id,
        "agent_name": agent_name,
        "cron_expression": row.cron_expression,
        "timezone": row.timezone,
        "prompt_template": row.prompt_template,
        "action_type": row.action_type,
        "action_target": row.action_target,
        "enabled": row.enabled,
        "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None,
        "next_run_at": row.next_run_at.isoformat() if row.next_run_at else None,
        "last_status": row.last_status,
        "last_error": row.last_error,
        "run_count": row.run_count,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


# ── List ─────────────────────────────────────────────────────────────
@router.get("/schedules")
def list_schedules(request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    rows = (
        db.query(ScheduledAgentJob)
          .filter(ScheduledAgentJob.user_id == user_id)
          .order_by(ScheduledAgentJob.created_at.desc())
          .all()
    )
    # Attach agent names in one go
    agent_ids = [r.agent_id for r in rows]
    agents = {a.id: a for a in db.query(Agent).filter(Agent.id.in_(agent_ids)).all()} if agent_ids else {}
    return {
        "items": [_serialize(r, agents[r.agent_id].name if r.agent_id in agents else None) for r in rows]
    }


# ── Create ───────────────────────────────────────────────────────────
@router.post("/schedules")
def create_schedule(
    payload: ScheduleCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    user_id = _current_user_id(request)

    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(404, "Agent not found")
    # Allow user's own agents OR shared ones (agent.user_id null/match)
    if agent.user_id and agent.user_id != user_id:
        raise HTTPException(403, "Agent not owned by you")

    row = ScheduledAgentJob(
        name=payload.name,
        user_id=user_id,
        client_id=agent.client_id,
        agent_id=payload.agent_id,
        cron_expression=payload.cron_expression,
        timezone=payload.timezone,
        prompt_template=payload.prompt_template,
        action_type=payload.action_type,
        action_target=payload.action_target,
        enabled=payload.enabled,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    if row.enabled:
        try:
            attach(row)
        except Exception as e:
            # Roll back enabled state if scheduler refuses
            row.enabled = False
            row.last_error = f"Schedule rejected: {e}"
            db.commit()

    return _serialize(row, agent.name)


# ── Update ───────────────────────────────────────────────────────────
@router.patch("/schedules/{job_id}")
def update_schedule(
    job_id: int,
    payload: ScheduleUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    user_id = _current_user_id(request)
    row = db.get(ScheduledAgentJob, job_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Schedule not found")

    data = payload.dict(exclude_unset=True)
    for k, v in data.items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)

    reattach(row)

    agent = db.get(Agent, row.agent_id)
    return _serialize(row, agent.name if agent else None)


# ── Delete ───────────────────────────────────────────────────────────
@router.delete("/schedules/{job_id}")
def delete_schedule(job_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(ScheduledAgentJob, job_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Schedule not found")
    detach(row.id)
    db.delete(row)
    db.commit()
    return {"deleted": True}


# ── Run-now ──────────────────────────────────────────────────────────
@router.post("/schedules/{job_id}/run")
def run_schedule_now(job_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(ScheduledAgentJob, job_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Schedule not found")
    run_now(row.id)
    return {"queued": True}
