# ai/src/generic_agents/api/routes/agents.py
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...api.schema.agents import AgentConfig, AgentOut, AgentShareRequest, AgentUpdate, SelectAgent

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent, AgentShare, PlatformFeatureAccess, UserModel


router = APIRouter(prefix="/agents", tags=["Agents"])


def _request_context(request: Request, db: Session) -> tuple[UserModel | None, set[str]]:
    state_user = getattr(request.state, "user", {}) or {}
    user_id = state_user.get("user_id") or state_user.get("sub")
    roles = set(state_user.get("realm_access", {}).get("roles", []) or [])
    user = db.get(UserModel, user_id) if user_id else None
    if user and user.role:
        roles.add(user.role)
    return user, roles


def _require_admin(request: Request, db: Session) -> tuple[UserModel, set[str]]:
    user, roles = _request_context(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user, roles


def _display_name(user: UserModel | None) -> str | None:
    if not user:
        return None
    full_name = " ".join(part for part in [user.first_name, user.last_name] if part).strip()
    return full_name or user.email or user.id


def _has_platform_feature(user_id: str, feature_key: str, db: Session) -> bool:
    return (
        db.query(PlatformFeatureAccess)
        .filter(
            PlatformFeatureAccess.user_id == user_id,
            PlatformFeatureAccess.feature_key == feature_key,
            PlatformFeatureAccess.resource_id == "*",
        )
        .first()
        is not None
    )


def _agent_to_dict(
    agent: Agent,
    *,
    is_shared: bool = False,
    can_edit: bool = True,
    owner_name: str | None = None,
) -> dict:
    return {
        "id": agent.id,
        "name": agent.name,
        "description": agent.description,
        "basePrompt": agent.base_prompt,
        "base_prompt": agent.base_prompt,
        "temperature": agent.temperature,
        "clientId": agent.client_id,
        "client_id": agent.client_id,
        "workspaceId": agent.workspace_id,
        "workspace_id": agent.workspace_id,
        "userId": agent.user_id,
        "user_id": agent.user_id,
        "isShared": is_shared,
        "is_shared": is_shared,
        "canEdit": can_edit,
        "can_edit": can_edit,
        "ownerName": owner_name,
        "owner_name": owner_name,
    }


@router.get("/share-targets")
def list_agent_share_targets(request: Request, db: Session = Depends(get_db)):
    current_user, roles = _require_admin(request, db)
    query = select(UserModel).order_by(UserModel.created_at.desc())
    if "super_admin" not in roles:
        if not current_user.client_id:
            return {"users": []}
        query = query.where(UserModel.client_id == current_user.client_id)

    users = [
        {
            "id": user.id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "role": user.role,
            "client_id": user.client_id,
        }
        for user in db.scalars(query).all()
        if user.id != current_user.id
    ]
    return {"users": users}


@router.get("/{agent_id}/shares")
def list_agent_shares(agent_id: int, request: Request, db: Session = Depends(get_db)):
    current_user, roles = _require_admin(request, db)
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    if "super_admin" not in roles and agent.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can manage this agent")

    shares = (
        db.query(AgentShare, UserModel)
        .outerjoin(UserModel, UserModel.id == AgentShare.target_user_id)
        .filter(AgentShare.agent_id == agent_id)
        .order_by(AgentShare.created_at.desc())
        .all()
    )
    return {
        "shares": [
            {
                "id": share.id,
                "agent_id": share.agent_id,
                "target_user_id": share.target_user_id,
                "targetUserId": share.target_user_id,
                "target_name": _display_name(user),
                "targetName": _display_name(user),
                "target_email": user.email if user else None,
                "targetEmail": user.email if user else None,
            }
            for share, user in shares
        ]
    }


@router.put("/{agent_id}/shares")
def replace_agent_shares(
    agent_id: int,
    payload: AgentShareRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    current_user, roles = _require_admin(request, db)
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    if "super_admin" not in roles and agent.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can manage this agent")

    target_ids = {target_id for target_id in payload.target_user_ids if target_id and target_id != agent.user_id}
    valid_targets = set()
    if target_ids:
        valid_targets = {
            user.id
            for user in db.scalars(select(UserModel).where(UserModel.id.in_(target_ids))).all()
        }

    existing = db.query(AgentShare).filter(AgentShare.agent_id == agent_id).all()
    existing_target_ids = {share.target_user_id for share in existing}
    for share in existing:
        if share.target_user_id not in valid_targets:
            db.delete(share)

    for target_user_id in valid_targets - existing_target_ids:
        db.add(
            AgentShare(
                agent_id=agent.id,
                owner_user_id=agent.user_id or current_user.id,
                target_user_id=target_user_id,
                created_by_user_id=current_user.id,
                access_level="use",
            )
        )

    db.commit()
    return {"ok": True, "targetUserIds": sorted(valid_targets)}


@router.put("/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, payload: AgentUpdate, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)

    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(agent, field, value)

    db.commit()
    db.refresh(agent)
    return agent


@router.delete("/{agent_id}")
def delete_agent(agent_id: int, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)

    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    db.delete(agent)
    db.commit()

    return {"ok": True, "message": f"Agent {agent_id} deleted successfully"}


@router.post("/select")
def select_agent(payload: SelectAgent, db: Session = Depends(get_db)):
    user = db.get(UserModel, payload.user_id)
    if not user:
        user = UserModel(
            id=payload.user_id,
            first_name="",
            last_name="",
            email=f"{payload.user_id}@example.com",
            status="online",
            last_connection=datetime.utcnow(),
        )
        db.add(user)

    user.selected_agent = str(payload.agent_id)
    user.last_connection = datetime.utcnow()
    db.commit()

    return {"ok": True, "selection": payload.model_dump()}


@router.get("/")
def list_agents(db: Session = Depends(get_db)):
    records = db.scalars(select(Agent).order_by(Agent.created_at.desc())).all()
    return [_agent_to_dict(agent) for agent in records]


@router.get("/user/{user_id}")
def list_agents_by_user(
    user_id: str,
    workspace_id: str | None = None,
    db: Session = Depends(get_db),
):
    base_stmt = select(Agent).where(Agent.user_id == user_id)

    if workspace_id:
        base_stmt = base_stmt.where(Agent.workspace_id == workspace_id)

    total_count = db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0
    records = db.scalars(base_stmt.order_by(Agent.created_at.desc())).all()

    shared_rows = (
        db.query(Agent, UserModel)
        .join(AgentShare, AgentShare.agent_id == Agent.id)
        .outerjoin(UserModel, UserModel.id == Agent.user_id)
        .filter(AgentShare.target_user_id == user_id)
        .order_by(AgentShare.created_at.desc())
        .all()
    )

    return {
        "agents": [_agent_to_dict(agent) for agent in records]
        + [
            _agent_to_dict(
                agent,
                is_shared=True,
                can_edit=False,
                owner_name=_display_name(owner),
            )
            for agent, owner in shared_rows
        ],
        "count": total_count + len(shared_rows),
    }


@router.post("/", response_model=None)
def create_agent(agent: AgentConfig, request: Request, db: Session = Depends(get_db)):
    current_user, roles = _request_context(request, db)
    if not current_user:
        raise HTTPException(status_code=401, detail="Authentication required")

    target_user_id = agent.user_id or current_user.id
    if target_user_id != current_user.id and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Cannot create an agent for another user")

    if "super_admin" not in roles and not _has_platform_feature(current_user.id, "agent_creation", db):
        raise HTTPException(status_code=403, detail="Agent creation access required")

    user = db.query(UserModel).filter(UserModel.id == target_user_id).first()
    selected_client_id = user.client_id if user else None

    db_agent = Agent(
        name=agent.name,
        description=agent.description,
        base_prompt=agent.base_prompt,
        temperature=agent.temperature,
        client_id=selected_client_id,
        workspace_id=agent.workspace_id,
        user_id=target_user_id,
    )
    db.add(db_agent)

    db.commit()

    db.refresh(db_agent)
    return {"status": "ok", "id": db_agent.id}
