# ai/src/generic_agents/api/routes/automations.py
"""
User-scoped automation endpoints.

  /automations/schedules            — CRUD on cron-scheduled agent jobs
  /automations/schedules/{id}/run   — fire-and-forget immediate run

Webhooks (B), recipes (C) and visual workflows (D) will plug onto this
prefix in subsequent iterations.
"""
import os
import secrets as _secrets
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, validator
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import (
    AgentWebhook,
    AutomationRecipe,
    AutomationWorkflow,
    AutomationWorkflowRun,
    ScheduledAgentJob,
)
from ai.src.platform_core.db.models import Agent, AgentShare
from ...services.scheduler_service import attach, detach, reattach, run_now
from ...services.webhook_service import run_webhook_in_background, verify_signature


router = APIRouter(prefix="/automations", tags=["Automations"])


def _current_user_id(request: Request) -> str:
    parsed = getattr(request.state, "user", None) or {}
    uid = parsed.get("user_id") or parsed.get("sub")
    if not uid:
        raise HTTPException(401, "Not authenticated")
    return uid


def _can_use_agent(db: Session, agent: Agent, user_id: str) -> bool:
    if not agent.user_id or agent.user_id == user_id:
        return True
    return db.query(AgentShare.id).filter(
        AgentShare.agent_id == agent.id,
        AgentShare.target_user_id == user_id,
    ).first() is not None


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
    if not _can_use_agent(db, agent, user_id):
        raise HTTPException(403, "Agent not shared with you")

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


# ════════════════════════════════════════════════════════════════════
#  Webhooks d'entrée — système externe → agent run
# ════════════════════════════════════════════════════════════════════
_PUBLIC_AI_URL = (os.getenv("PUBLIC_AI_URL") or "").rstrip("/")


def _build_trigger_url(token: str) -> str:
    path = f"/triggers/{token}"
    return f"{_PUBLIC_AI_URL}{path}" if _PUBLIC_AI_URL else f"/ai{path}"


class WebhookCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    agent_id: int
    prompt_template: str = Field(..., min_length=1)
    action_type: str = Field("noop", pattern="^(conversation|email|slack|teams|webhook|noop)$")
    action_target: Optional[dict] = None
    secret: Optional[str] = None  # if set, X-Signature header required
    enabled: bool = True


class WebhookUpdate(BaseModel):
    name: Optional[str] = None
    prompt_template: Optional[str] = None
    action_type: Optional[str] = None
    action_target: Optional[dict] = None
    secret: Optional[str] = None
    enabled: Optional[bool] = None


def _serialize_webhook(row: AgentWebhook, agent_name: Optional[str] = None) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "user_id": row.user_id,
        "client_id": row.client_id,
        "agent_id": row.agent_id,
        "agent_name": agent_name,
        "token": row.token,
        "trigger_url": _build_trigger_url(row.token),
        "has_secret": bool(row.secret),
        "prompt_template": row.prompt_template,
        "action_type": row.action_type,
        "action_target": row.action_target,
        "enabled": row.enabled,
        "last_called_at": row.last_called_at.isoformat() if row.last_called_at else None,
        "last_status": row.last_status,
        "last_error": row.last_error,
        "call_count": row.call_count,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/webhooks")
def list_webhooks(request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    rows = (
        db.query(AgentWebhook)
          .filter(AgentWebhook.user_id == user_id)
          .order_by(AgentWebhook.created_at.desc())
          .all()
    )
    agent_ids = [r.agent_id for r in rows]
    agents = {a.id: a for a in db.query(Agent).filter(Agent.id.in_(agent_ids)).all()} if agent_ids else {}
    return {
        "items": [_serialize_webhook(r, agents[r.agent_id].name if r.agent_id in agents else None) for r in rows]
    }


@router.post("/webhooks")
def create_webhook(payload: WebhookCreate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)

    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(404, "Agent not found")
    if not _can_use_agent(db, agent, user_id):
        raise HTTPException(403, "Agent not shared with you")

    row = AgentWebhook(
        name=payload.name,
        user_id=user_id,
        client_id=agent.client_id,
        agent_id=payload.agent_id,
        token=_secrets.token_hex(16),  # 32 hex chars, unguessable
        secret=payload.secret or None,
        prompt_template=payload.prompt_template,
        action_type=payload.action_type,
        action_target=payload.action_target,
        enabled=payload.enabled,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_webhook(row, agent.name)


@router.patch("/webhooks/{webhook_id}")
def update_webhook(webhook_id: int, payload: WebhookUpdate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AgentWebhook, webhook_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Webhook not found")
    data = payload.dict(exclude_unset=True)
    for k, v in data.items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    agent = db.get(Agent, row.agent_id)
    return _serialize_webhook(row, agent.name if agent else None)


@router.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AgentWebhook, webhook_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Webhook not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.post("/webhooks/{webhook_id}/rotate-token")
def rotate_webhook_token(webhook_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AgentWebhook, webhook_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Webhook not found")
    row.token = _secrets.token_hex(16)
    db.commit()
    db.refresh(row)
    agent = db.get(Agent, row.agent_id)
    return _serialize_webhook(row, agent.name if agent else None)


# ── PUBLIC trigger endpoint — no auth, only the unguessable token ───
public_trigger_router = APIRouter(prefix="/triggers", tags=["Webhook Triggers"])


@public_trigger_router.post("/{token}")
async def trigger_webhook(token: str, request: Request, db: Session = Depends(get_db)):
    """
    Public endpoint hit by external systems. The opaque token is the only
    auth — the route is whitelisted in the introspection middleware.
    Body: any JSON. Available in prompt as {{payload.foo}}.
    Optional 'X-Signature: sha256=<hmac-hex>' verified against webhook.secret.
    """
    row = db.query(AgentWebhook).filter(AgentWebhook.token == token).first()
    if not row or not row.enabled:
        raise HTTPException(404, "Webhook not found or disabled")

    raw = await request.body()
    # Optional HMAC verification
    if row.secret:
        sig = request.headers.get("X-Signature") or request.headers.get("x-signature")
        if not verify_signature(row.secret, raw, sig):
            raise HTTPException(401, "Invalid or missing X-Signature")

    try:
        payload = await request.json() if raw else {}
    except Exception:
        payload = {"_raw": raw.decode("utf-8", errors="replace")[:4000]}

    headers = {k: v for k, v in request.headers.items()}
    run_webhook_in_background(row.id, payload, headers)
    return {"queued": True, "webhook_id": row.id}


# ════════════════════════════════════════════════════════════════════
#  Conditional recipes — IF tool output matches THEN action
# ════════════════════════════════════════════════════════════════════
_RECIPE_OPS = {"eq", "neq", "gt", "gte", "lt", "lte", "contains", "regex"}


class RecipeCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    trigger_tool: str = Field(..., min_length=1, max_length=120)
    condition_path: Optional[str] = None
    condition_operator: str = "contains"
    condition_value: Optional[str] = None
    action_type: str = Field("noop", pattern="^(conversation|email|slack|teams|webhook|noop)$")
    action_target: Optional[dict] = None
    action_template: Optional[str] = None
    enabled: bool = True

    @validator("condition_operator")
    def _validate_op(cls, v):
        if v not in _RECIPE_OPS:
            raise ValueError(f"Invalid operator. Allowed: {sorted(_RECIPE_OPS)}")
        return v


class RecipeUpdate(BaseModel):
    name: Optional[str] = None
    trigger_tool: Optional[str] = None
    condition_path: Optional[str] = None
    condition_operator: Optional[str] = None
    condition_value: Optional[str] = None
    action_type: Optional[str] = None
    action_target: Optional[dict] = None
    action_template: Optional[str] = None
    enabled: Optional[bool] = None

    @validator("condition_operator")
    def _validate_op(cls, v):
        if v is None:
            return v
        if v not in _RECIPE_OPS:
            raise ValueError(f"Invalid operator. Allowed: {sorted(_RECIPE_OPS)}")
        return v


def _serialize_recipe(row: AutomationRecipe) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "user_id": row.user_id,
        "client_id": row.client_id,
        "trigger_tool": row.trigger_tool,
        "condition_path": row.condition_path,
        "condition_operator": row.condition_operator,
        "condition_value": row.condition_value,
        "action_type": row.action_type,
        "action_target": row.action_target,
        "action_template": row.action_template,
        "enabled": row.enabled,
        "last_fired_at": row.last_fired_at.isoformat() if row.last_fired_at else None,
        "last_status": row.last_status,
        "last_error": row.last_error,
        "fire_count": row.fire_count,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/recipes")
def list_recipes(request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    rows = (
        db.query(AutomationRecipe)
          .filter(AutomationRecipe.user_id == user_id)
          .order_by(AutomationRecipe.created_at.desc())
          .all()
    )
    return {"items": [_serialize_recipe(r) for r in rows]}


@router.post("/recipes")
def create_recipe(payload: RecipeCreate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = AutomationRecipe(
        name=payload.name,
        user_id=user_id,
        trigger_tool=payload.trigger_tool,
        condition_path=payload.condition_path,
        condition_operator=payload.condition_operator,
        condition_value=payload.condition_value,
        action_type=payload.action_type,
        action_target=payload.action_target,
        action_template=payload.action_template,
        enabled=payload.enabled,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_recipe(row)


@router.patch("/recipes/{recipe_id}")
def update_recipe(recipe_id: int, payload: RecipeUpdate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationRecipe, recipe_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Recipe not found")
    data = payload.dict(exclude_unset=True)
    for k, v in data.items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return _serialize_recipe(row)


@router.delete("/recipes/{recipe_id}")
def delete_recipe(recipe_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationRecipe, recipe_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Recipe not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.post("/recipes/{recipe_id}/test")
def test_recipe(
    recipe_id: int,
    body: dict,
    request: Request,
    db: Session = Depends(get_db),
):
    """Run the matcher on a hypothetical tool_output without dispatching."""
    user_id = _current_user_id(request)
    row = db.get(AutomationRecipe, recipe_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Recipe not found")

    sample = body.get("tool_output") or ""
    from ...services.recipe_service import _resolve_path, _try_parse_json, evaluate, render_action_body

    parsed = _try_parse_json(sample)
    lhs = _resolve_path(parsed, row.condition_path, sample)
    matched = evaluate(row.condition_operator, lhs, row.condition_value)
    rendered = render_action_body(row.action_template, parsed, sample, lhs) if matched else None
    return {
        "matched": matched,
        "resolved_value": lhs if not isinstance(lhs, (dict, list)) else "[complex]",
        "rendered_body": rendered,
    }


# ════════════════════════════════════════════════════════════════════
#  Visual workflows (vague D, v0.1)
# ════════════════════════════════════════════════════════════════════
class WorkflowCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    definition: dict = Field(default_factory=dict)
    enabled: bool = True


class WorkflowUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    definition: Optional[dict] = None
    enabled: Optional[bool] = None


def _serialize_workflow(row: AutomationWorkflow) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "description": row.description,
        "user_id": row.user_id,
        "client_id": row.client_id,
        "definition": row.definition or {"nodes": [], "edges": []},
        "enabled": row.enabled,
        "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None,
        "last_status": row.last_status,
        "last_error": row.last_error,
        "run_count": row.run_count,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/workflows")
def list_workflows(request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    rows = (
        db.query(AutomationWorkflow)
          .filter(AutomationWorkflow.user_id == user_id)
          .order_by(AutomationWorkflow.created_at.desc())
          .all()
    )
    return {"items": [_serialize_workflow(r) for r in rows]}


@router.get("/workflows/{workflow_id}")
def get_workflow(workflow_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationWorkflow, workflow_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Workflow not found")
    return _serialize_workflow(row)


@router.post("/workflows")
def create_workflow(payload: WorkflowCreate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = AutomationWorkflow(
        name=payload.name,
        description=payload.description,
        user_id=user_id,
        definition=payload.definition or {"nodes": [], "edges": []},
        enabled=payload.enabled,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_workflow(row)


@router.patch("/workflows/{workflow_id}")
def update_workflow(workflow_id: int, payload: WorkflowUpdate, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationWorkflow, workflow_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Workflow not found")
    data = payload.dict(exclude_unset=True)
    for k, v in data.items():
        setattr(row, k, v)
    db.commit()
    db.refresh(row)
    return _serialize_workflow(row)


@router.delete("/workflows/{workflow_id}")
def delete_workflow(workflow_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationWorkflow, workflow_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Workflow not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.post("/workflows/{workflow_id}/run")
def run_workflow(workflow_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationWorkflow, workflow_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Workflow not found")
    from ...services.workflow_service import run_workflow_in_background
    run_workflow_in_background(row.id)
    return {"queued": True}


@router.get("/workflows/{workflow_id}/runs")
def list_workflow_runs(workflow_id: int, request: Request, db: Session = Depends(get_db)):
    user_id = _current_user_id(request)
    row = db.get(AutomationWorkflow, workflow_id)
    if not row or row.user_id != user_id:
        raise HTTPException(404, "Workflow not found")
    runs = (
        db.query(AutomationWorkflowRun)
          .filter(AutomationWorkflowRun.workflow_id == workflow_id)
          .order_by(AutomationWorkflowRun.started_at.desc())
          .limit(25)
          .all()
    )
    return {
        "items": [
            {
                "id": r.id,
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "finished_at": r.finished_at.isoformat() if r.finished_at else None,
                "status": r.status,
                "trace": r.trace,
                "error": r.error,
            }
            for r in runs
        ]
    }
