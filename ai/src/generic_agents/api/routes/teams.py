# ai/src/generic_agents/api/routes/teams.py
import json
import os
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Optional, List

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import (
    Agent, AgentShare, AgentTeam, AgentTeamShare, AgentTeamMember, AgentTeamConnection,
    AgentTeamRun, AgentTeamRunStep, UserModel,
)
from ai.src.platform_core.utils.logger import log
from ...api.schema.teams import (
    TeamCreate, TeamUpdate, TeamOut, TeamFullOut,
    TeamMemberCreate, TeamMemberOut,
    TeamConnectionCreate, TeamConnectionOut,
    TeamLayoutSave,
    TeamShareRequest,
)

router = APIRouter(prefix="/agent-teams", tags=["Agent Teams"])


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


def _ensure_agent_share(db: Session, agent: Agent, target_user_id: str, created_by_user_id: str) -> None:
    if not agent.id or target_user_id == agent.user_id:
        return
    exists = db.query(AgentShare.id).filter(
        AgentShare.agent_id == agent.id,
        AgentShare.target_user_id == target_user_id,
    ).first()
    if exists:
        return
    db.add(
        AgentShare(
            agent_id=agent.id,
            owner_user_id=agent.user_id or created_by_user_id,
            target_user_id=target_user_id,
            created_by_user_id=created_by_user_id,
            access_level="use",
        )
    )


# ─── TEAM CRUD ────────────────────────────────────────────

@router.post("/", response_model=TeamOut)
def create_team(payload: TeamCreate, db: Session = Depends(get_db)):
    team = AgentTeam(
        name=payload.name,
        description=payload.description,
        user_id=payload.user_id,
        workspace_id=payload.workspace_id,
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    return team


@router.get("/user/{user_id}")
def list_teams(user_id: str, workspace_id: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(AgentTeam).filter(AgentTeam.user_id == user_id)
    if workspace_id:
        query = query.filter(AgentTeam.workspace_id == workspace_id)
    teams = query.order_by(AgentTeam.updated_at.desc()).all()
    shared_rows = (
        db.query(AgentTeam, UserModel)
        .join(AgentTeamShare, AgentTeamShare.team_id == AgentTeam.id)
        .outerjoin(UserModel, UserModel.id == AgentTeam.user_id)
        .filter(AgentTeamShare.target_user_id == user_id)
        .order_by(AgentTeamShare.created_at.desc())
        .all()
    )
    return {
        "teams": [_team_to_dict(t) for t in teams] + [
            _team_to_dict(team, is_shared=True, can_edit=False, owner_name=_display_name(owner))
            for team, owner in shared_rows
        ]
    }


@router.get("/{team_id}/shares")
def list_team_shares(team_id: int, request: Request, db: Session = Depends(get_db)):
    current_user, roles = _require_admin(request, db)
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    if "super_admin" not in roles and team.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can manage this team")

    shares = (
        db.query(AgentTeamShare, UserModel)
        .outerjoin(UserModel, UserModel.id == AgentTeamShare.target_user_id)
        .filter(AgentTeamShare.team_id == team_id)
        .order_by(AgentTeamShare.created_at.desc())
        .all()
    )
    return {
        "shares": [
            {
                "id": share.id,
                "team_id": share.team_id,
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


@router.put("/{team_id}/shares")
def replace_team_shares(
    team_id: int,
    payload: TeamShareRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    current_user, roles = _require_admin(request, db)
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    if "super_admin" not in roles and team.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can manage this team")

    target_ids = {target_id for target_id in payload.target_user_ids if target_id and target_id != team.user_id}
    valid_targets = set()
    if target_ids:
        valid_targets = {
            user.id
            for user in db.query(UserModel).filter(UserModel.id.in_(target_ids)).all()
        }

    existing = db.query(AgentTeamShare).filter(AgentTeamShare.team_id == team_id).all()
    existing_target_ids = {share.target_user_id for share in existing}
    for share in existing:
        if share.target_user_id not in valid_targets:
            db.delete(share)

    for target_user_id in valid_targets - existing_target_ids:
        db.add(
            AgentTeamShare(
                team_id=team.id,
                owner_user_id=team.user_id,
                target_user_id=target_user_id,
                created_by_user_id=current_user.id,
                access_level="use",
            )
        )

    for target_user_id in valid_targets:
        for member in team.members or []:
            if member.agent:
                _ensure_agent_share(db, member.agent, target_user_id, current_user.id)

    db.commit()
    return {"ok": True, "targetUserIds": sorted(valid_targets)}


@router.get("/{team_id}", response_model=TeamFullOut)
def get_team(team_id: int, db: Session = Depends(get_db)):
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    return _team_full(team)


@router.put("/{team_id}", response_model=TeamOut)
def update_team(team_id: int, payload: TeamUpdate, db: Session = Depends(get_db)):
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(team, field, value)
    db.commit()
    db.refresh(team)
    return team


@router.delete("/{team_id}")
def delete_team(team_id: int, db: Session = Depends(get_db)):
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    db.delete(team)
    db.commit()
    return {"ok": True}


# ─── MEMBERS ──────────────────────────────────────────────

@router.post("/{team_id}/members", response_model=TeamMemberOut)
def add_member(team_id: int, payload: TeamMemberCreate, db: Session = Depends(get_db)):
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    member = AgentTeamMember(
        team_id=team_id,
        agent_id=payload.agent_id,
        position_x=payload.position_x,
        position_y=payload.position_y,
        role=payload.role,
        execution_order=payload.execution_order,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return _member_out(member, agent)


@router.delete("/{team_id}/members/{member_id}")
def remove_member(team_id: int, member_id: int, db: Session = Depends(get_db)):
    member = db.query(AgentTeamMember).filter(
        AgentTeamMember.id == member_id,
        AgentTeamMember.team_id == team_id,
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    # Also delete connections involving this member
    db.query(AgentTeamConnection).filter(
        (AgentTeamConnection.from_member_id == member_id) |
        (AgentTeamConnection.to_member_id == member_id)
    ).delete(synchronize_session=False)
    db.delete(member)
    db.commit()
    return {"ok": True}


# ─── LAYOUT (bulk save) ──────────────────────────────────

@router.put("/{team_id}/layout", response_model=TeamFullOut)
def save_layout(team_id: int, payload: TeamLayoutSave, db: Session = Depends(get_db)):
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    # Clear existing members and connections
    db.query(AgentTeamConnection).filter(AgentTeamConnection.team_id == team_id).delete(synchronize_session=False)
    db.query(AgentTeamMember).filter(AgentTeamMember.team_id == team_id).delete(synchronize_session=False)
    db.flush()

    # Re-create members
    agent_id_to_member = {}
    for m in payload.members:
        agent = db.get(Agent, m.agent_id)
        if not agent:
            continue
        member = AgentTeamMember(
            team_id=team_id,
            agent_id=m.agent_id,
            position_x=m.position_x,
            position_y=m.position_y,
            role=m.role,
            execution_order=m.execution_order,
        )
        db.add(member)
        db.flush()
        agent_id_to_member[m.agent_id] = member.id

    # Re-create connections
    for c in payload.connections:
        from_id = agent_id_to_member.get(c.from_agent_id)
        to_id = agent_id_to_member.get(c.to_agent_id)
        if from_id and to_id:
            conn = AgentTeamConnection(
                team_id=team_id,
                from_member_id=from_id,
                to_member_id=to_id,
            )
            db.add(conn)

    db.commit()
    db.refresh(team)
    return _team_full(team)


# ─── HELPERS ──────────────────────────────────────────────

def _team_to_dict(
    team: AgentTeam,
    *,
    is_shared: bool = False,
    can_edit: bool = True,
    owner_name: str | None = None,
) -> dict:
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "user_id": team.user_id,
        "userId": team.user_id,
        "workspace_id": team.workspace_id,
        "workspaceId": team.workspace_id,
        "created_at": team.created_at,
        "updated_at": team.updated_at,
        "member_count": len(team.members) if team.members else 0,
        "is_shared": is_shared,
        "isShared": is_shared,
        "can_edit": can_edit,
        "canEdit": can_edit,
        "owner_name": owner_name,
        "ownerName": owner_name,
    }


def _member_out(member: AgentTeamMember, agent: Agent) -> TeamMemberOut:
    return TeamMemberOut(
        id=member.id,
        agent_id=member.agent_id,
        agent_name=agent.name if agent else None,
        agent_description=agent.description if agent else None,
        position_x=member.position_x,
        position_y=member.position_y,
        role=member.role,
        execution_order=member.execution_order,
    )


def _team_full(team: AgentTeam) -> TeamFullOut:
    members = []
    for m in (team.members or []):
        members.append(TeamMemberOut(
            id=m.id,
            agent_id=m.agent_id,
            agent_name=m.agent.name if m.agent else None,
            agent_description=m.agent.description if m.agent else None,
            position_x=m.position_x,
            position_y=m.position_y,
            role=m.role,
            execution_order=m.execution_order,
        ))

    connections = []
    for c in (team.connections or []):
        connections.append(TeamConnectionOut(
            id=c.id,
            from_member_id=c.from_member_id,
            to_member_id=c.to_member_id,
        ))

    return TeamFullOut(
        id=team.id,
        name=team.name,
        description=team.description,
        user_id=team.user_id,
        workspace_id=team.workspace_id,
        created_at=team.created_at,
        updated_at=team.updated_at,
        members=members,
        connections=connections,
    )


# ─── AI-powered team suggestion ──────────────────────────────
class SuggestRequest(BaseModel):
    user_id: str
    instructions: str = Field(..., min_length=4)
    workspace_id: Optional[str] = None


class SuggestedMember(BaseModel):
    agent_id: int
    agent_name: str
    role: str
    execution_order: int


class SuggestResponse(BaseModel):
    name: str
    description: str
    members: List[SuggestedMember]
    rationale: Optional[str] = None


_SUGGEST_SYSTEM_PROMPT = """You are an expert AI orchestrator. The user describes a goal.
Given the list of available custom agents, design a small team (3-6 agents)
that collaborate to accomplish the goal.

Output STRICT JSON, no markdown, no preamble. Schema:
{
  "name": "<short team name, max 6 words>",
  "description": "<one sentence purpose>",
  "members": [
    {"agent_id": <int>, "role": "<short role>", "execution_order": <1..N>}
  ],
  "rationale": "<one short sentence on why this composition>"
}

Rules:
- Use ONLY agent_id values from the provided list.
- Pick 3 to 6 agents max.
- execution_order is 1-based; agents that run in parallel can share the same order.
- If no agents fit, return members: [].
"""


def _call_suggest_llm(prompt_payload: str) -> dict | None:
    """Try Nebius (Qwen) first, OpenAI fallback. Returns parsed JSON or None."""
    from openai import OpenAI

    candidates = []
    nebius_key = os.getenv("NEBIUS_API_KEY")
    if nebius_key:
        candidates.append({
            "client": OpenAI(api_key=nebius_key, base_url="https://api.tokenfactory.nebius.com/v1/"),
            "model": os.getenv("SUGGEST_TEAM_MODEL_NEBIUS", "Qwen/Qwen3.5-397B-A17B-fast"),
            "label": "nebius",
        })
    openai_key = os.getenv("OPENAI_API_KEY_TITLE_GENERATOR") or os.getenv("OPENAI_API_KEY")
    if openai_key:
        candidates.append({
            "client": OpenAI(api_key=openai_key),
            "model": os.getenv("SUGGEST_TEAM_MODEL_OPENAI", "gpt-4o-mini"),
            "label": "openai",
        })

    for c in candidates:
        try:
            resp = c["client"].chat.completions.create(
                model=c["model"],
                messages=[
                    {"role": "system", "content": _SUGGEST_SYSTEM_PROMPT},
                    {"role": "user", "content": prompt_payload},
                ],
                temperature=0.4,
                max_tokens=900,
                response_format={"type": "json_object"},
                timeout=45,
            )
            raw = (resp.choices[0].message.content or "").strip()
            return json.loads(raw)
        except Exception as e:
            log.warning(f"[TEAM_SUGGEST] {c['label']} failed: {e}")
            continue
    return None


# ─── RUNS (trace history) ────────────────────────────────


def _run_to_dict(run: AgentTeamRun, *, with_steps: bool = False) -> dict:
    data = {
        "id": run.id,
        "team_id": run.team_id,
        "teamId": run.team_id,
        "conversation_id": run.conversation_id,
        "conversationId": run.conversation_id,
        "user_id": run.user_id,
        "user_message": run.user_message,
        "userMessage": run.user_message,
        "status": run.status,
        "error": run.error,
        "total_input_tokens": run.total_input_tokens,
        "totalInputTokens": run.total_input_tokens,
        "total_output_tokens": run.total_output_tokens,
        "totalOutputTokens": run.total_output_tokens,
        "total_cost_usd": run.total_cost_usd,
        "totalCostUsd": run.total_cost_usd,
        "started_at": run.started_at,
        "startedAt": run.started_at,
        "finished_at": run.finished_at,
        "finishedAt": run.finished_at,
        "duration_ms": (
            int((run.finished_at - run.started_at).total_seconds() * 1000)
            if run.started_at and run.finished_at else None
        ),
    }
    if with_steps:
        data["steps"] = [_step_to_dict(s) for s in (run.steps or [])]
    return data


def _step_to_dict(step: AgentTeamRunStep) -> dict:
    return {
        "id": step.id,
        "run_id": step.run_id,
        "runId": step.run_id,
        "member_id": step.member_id,
        "memberId": step.member_id,
        "agent_id": step.agent_id,
        "agentId": step.agent_id,
        "agent_name": step.agent_name,
        "agentName": step.agent_name,
        "role": step.role,
        "execution_order": step.execution_order,
        "executionOrder": step.execution_order,
        "status": step.status,
        "input": step.input,
        "output": step.output,
        "error": step.error,
        "input_tokens": step.input_tokens,
        "inputTokens": step.input_tokens,
        "output_tokens": step.output_tokens,
        "outputTokens": step.output_tokens,
        "latency_ms": step.latency_ms,
        "latencyMs": step.latency_ms,
        "started_at": step.started_at,
        "startedAt": step.started_at,
        "finished_at": step.finished_at,
        "finishedAt": step.finished_at,
    }


@router.get("/{team_id}/runs")
def list_team_runs(
    team_id: int,
    limit: int = 50,
    conversation_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Return the most recent runs for a team, optionally filtered by conversation."""
    team = db.get(AgentTeam, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    q = db.query(AgentTeamRun).filter(AgentTeamRun.team_id == team_id)
    if conversation_id:
        q = q.filter(AgentTeamRun.conversation_id == conversation_id)
    runs = q.order_by(AgentTeamRun.started_at.desc().nullslast()).limit(max(1, min(limit, 200))).all()
    return {"runs": [_run_to_dict(r) for r in runs]}


@router.get("/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    """Return a single run with its full step trace (inputs/outputs/timing)."""
    run = db.get(AgentTeamRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return _run_to_dict(run, with_steps=True)


@router.post("/suggest", response_model=SuggestResponse)
def suggest_team(payload: SuggestRequest, db: Session = Depends(get_db)):
    owned_agents = db.query(Agent).filter(Agent.user_id == payload.user_id).all()
    shared_agents = (
        db.query(Agent)
        .join(AgentShare, AgentShare.agent_id == Agent.id)
        .filter(AgentShare.target_user_id == payload.user_id)
        .all()
    )
    agents = owned_agents + [agent for agent in shared_agents if agent.id not in {a.id for a in owned_agents}]
    if not agents:
        raise HTTPException(400, "No custom agents available to assemble a team")

    catalog = [
        {
            "id": a.id,
            "name": a.name,
            "description": (a.description or "")[:240],
        }
        for a in agents
    ]

    user_payload = json.dumps(
        {"goal": payload.instructions, "available_agents": catalog},
        ensure_ascii=False,
    )

    parsed = _call_suggest_llm(user_payload)
    if not parsed:
        raise HTTPException(503, "LLM suggestion service unavailable")

    # Validate / sanitize against catalog
    valid_ids = {a.id: a for a in agents}
    members_in = parsed.get("members") or []
    members_out: list[SuggestedMember] = []
    for idx, m in enumerate(members_in[:6], start=1):
        try:
            aid = int(m.get("agent_id"))
        except (TypeError, ValueError):
            continue
        if aid not in valid_ids:
            continue
        members_out.append(SuggestedMember(
            agent_id=aid,
            agent_name=valid_ids[aid].name,
            role=str(m.get("role") or "member")[:80],
            execution_order=int(m.get("execution_order") or idx),
        ))

    return SuggestResponse(
        name=str(parsed.get("name") or "AI-suggested Team")[:120],
        description=str(parsed.get("description") or "")[:500],
        members=members_out,
        rationale=str(parsed.get("rationale") or "")[:500] or None,
    )
