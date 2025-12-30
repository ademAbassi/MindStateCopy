# ai/src/generic_agents/api/routes/agents.py
from datetime import datetime
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from typing import Optional

from ...api.schema.agents import AgentConfig, AgentOut, AgentUpdate, SelectAgent
from ...db.models import Conversation
from ...services import agent_service, chat_service, conversation_service

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent, UserModel
from ai.src.platform_core.services import workspace_service


router = APIRouter(prefix="/agents", tags=["Agents"])


@router.put("/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, payload: AgentUpdate, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)

    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    # Update only provided fields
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
    return [
        {
            "id": agent.id,
            "name": agent.name,
            "description": agent.description,
            "basePrompt": agent.base_prompt,
            "temperature": agent.temperature,
            "clientId": agent.client_id,
            "workspaceId": agent.workspace_id,
        }
        for agent in records
    ]


@router.get("/user/{user_id}")
def list_agents_by_user(
    user_id: str,
    workspace_id: str | None = None,
    db: Session = Depends(get_db)
):
    # Base query
    base_stmt = select(Agent).where(Agent.user_id == user_id)

    if workspace_id:
        base_stmt = base_stmt.where(Agent.workspace_id == workspace_id)

    # 🔹 Count query
    count_stmt = select(func.count()).select_from(
        base_stmt.subquery()
    )
    total_count = db.scalar(count_stmt)

    # 🔹 Data query
    stmt = base_stmt.order_by(Agent.created_at.desc())
    records = db.scalars(stmt).all()

    return {
        "agents": [
            {
                "id": agent.id,
                "name": agent.name,
                "description": agent.description,
                "basePrompt": agent.base_prompt,
                "temperature": agent.temperature,
                "clientId": agent.client_id,
                "workspaceId": agent.workspace_id,
            }
            for agent in records
        ],
        "count": total_count
    }


@router.post("/", response_model=None)
def create_agent(agent: AgentConfig, db: Session = Depends(get_db)):
    db_agent = Agent(
        name=agent.name,
        description=agent.description,
        base_prompt=agent.base_prompt,
        temperature=agent.temperature,
        client_id=agent.client_id,
        workspace_id=agent.workspace_id,
        user_id=agent.user_id,
    )
    db.add(db_agent)

    db.commit()

    db.refresh(db_agent)
    return {"status": "ok", "id": db_agent.id}
