# ai/src/generic_agents/api/routes/audit.py
"""
Super-admin audit trail of every tool call made by agents.
Lets admins answer: "which agent did what, when, with which args, did it
succeed?" — useful for compliance + debugging customer issues.
"""
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import AgentActionLog


router = APIRouter(prefix="/admin/audit", tags=["Admin - Audit"])


def _require_admin(request: Request):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")
    return parsed


@router.get("/actions")
def list_agent_actions(
    request: Request,
    db: Session = Depends(get_db),
    user_id: Optional[str] = Query(None, description="Filter by user"),
    client_id: Optional[str] = Query(None, description="Filter by client/tenant"),
    conversation_id: Optional[str] = Query(None),
    tool_name: Optional[str] = Query(None),
    status: Optional[str] = Query(None, pattern="^(success|error)$"),
    since: Optional[str] = Query(None, description="ISO date — only logs after"),
    until: Optional[str] = Query(None, description="ISO date — only logs before"),
    search: Optional[str] = Query(None, description="Substring match on tool_name/args"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    """Paginated, filtered list of audit rows. Newest first."""
    _require_admin(request)

    q = db.query(AgentActionLog)

    if user_id:
        q = q.filter(AgentActionLog.user_id == user_id)
    if client_id:
        q = q.filter(AgentActionLog.client_id == client_id)
    if conversation_id:
        q = q.filter(AgentActionLog.conversation_id == conversation_id)
    if tool_name:
        q = q.filter(AgentActionLog.tool_name == tool_name)
    if status:
        q = q.filter(AgentActionLog.status == status)
    if since:
        try:
            q = q.filter(AgentActionLog.created_at >= datetime.fromisoformat(since))
        except ValueError:
            raise HTTPException(400, "Invalid 'since' (ISO 8601 expected)")
    if until:
        try:
            q = q.filter(AgentActionLog.created_at <= datetime.fromisoformat(until))
        except ValueError:
            raise HTTPException(400, "Invalid 'until' (ISO 8601 expected)")
    if search:
        like = f"%{search}%"
        q = q.filter(AgentActionLog.tool_name.ilike(like))

    total = q.with_entities(func.count(AgentActionLog.id)).scalar() or 0

    rows = (
        q.order_by(AgentActionLog.created_at.desc())
         .offset(offset)
         .limit(limit)
         .all()
    )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": r.id,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "conversation_id": r.conversation_id,
                "user_id": r.user_id,
                "client_id": r.client_id,
                "tool_name": r.tool_name,
                "tool_args": r.tool_args,
                "result_summary": r.result_summary,
                "status": r.status,
                "error_message": r.error_message,
                "duration_ms": r.duration_ms,
            }
            for r in rows
        ],
    }


@router.get("/tools")
def list_distinct_tools(request: Request, db: Session = Depends(get_db)):
    """Return the distinct tool_name values seen so far (for the filter dropdown)."""
    _require_admin(request)
    rows = (
        db.query(AgentActionLog.tool_name, func.count(AgentActionLog.id).label("n"))
          .group_by(AgentActionLog.tool_name)
          .order_by(func.count(AgentActionLog.id).desc())
          .all()
    )
    return {"tools": [{"name": r[0], "count": r[1]} for r in rows]}


@router.get("/stats")
def audit_stats(request: Request, db: Session = Depends(get_db)):
    """Quick counters for the admin dashboard header."""
    _require_admin(request)
    total = db.query(func.count(AgentActionLog.id)).scalar() or 0
    errors = (
        db.query(func.count(AgentActionLog.id))
          .filter(AgentActionLog.status == "error")
          .scalar()
        or 0
    )
    last_24h = (
        db.query(func.count(AgentActionLog.id))
          .filter(AgentActionLog.created_at >= datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0))
          .scalar()
        or 0
    )
    return {"total": total, "errors": errors, "today": last_24h}
