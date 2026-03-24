# ai/src/generic_agents/api/routes/teams.py
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import (
    Agent, AgentTeam, AgentTeamMember, AgentTeamConnection,
)
from ...api.schema.teams import (
    TeamCreate, TeamUpdate, TeamOut, TeamFullOut,
    TeamMemberCreate, TeamMemberOut,
    TeamConnectionCreate, TeamConnectionOut,
    TeamLayoutSave,
)

router = APIRouter(prefix="/agent-teams", tags=["Agent Teams"])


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
    return {"teams": [_team_to_dict(t) for t in teams]}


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

def _team_to_dict(team: AgentTeam) -> dict:
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "user_id": team.user_id,
        "workspace_id": team.workspace_id,
        "created_at": team.created_at,
        "updated_at": team.updated_at,
        "member_count": len(team.members) if team.members else 0,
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
