from datetime import datetime

import openai
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import Agent, UserModel

router = APIRouter(prefix="/agents", tags=["Agents"])


class SelectAgent(BaseModel):
    user_id: str
    agent_id: str
    workspace_id: str | None = None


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

    return {"ok": True, "selection": payload.dict()}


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


class AgentConfig(BaseModel):
    name: str
    description: str | None = None
    base_prompt: str = Field(alias="basePrompt")
    temperature: float = 0.7
    client_id: str | None = Field(default=None, alias="clientId")
    workspace_id: str | None = Field(default=None, alias="workspaceId")

    class Config:
        allow_population_by_field_name = True


@router.post("/", response_model=None)
def create_agent(agent: AgentConfig, db: Session = Depends(get_db)):
    db_agent = Agent(
        name=agent.name,
        description=agent.description,
        base_prompt=agent.base_prompt,
        temperature=agent.temperature,
        client_id=agent.client_id,
        workspace_id=agent.workspace_id,
    )
    db.add(db_agent)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Agent name already exists")

    db.refresh(db_agent)
    return {"status": "ok", "id": db_agent.id}


@router.post("/{agent_id}/chat")
async def chat(agent_id: str, message: dict, model: str = "gpt-4o-mini", db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    if "message" not in message:
        raise HTTPException(status_code=400, detail="Message content required")

    temperature = agent.temperature
    try:
        temperature_value = float(temperature) if temperature is not None else 0.7
    except (TypeError, ValueError):
        temperature_value = 0.7

    base_prompt = agent.base_prompt or ""

    response = openai.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": base_prompt},
            {"role": "user", "content": message["message"]},
        ],
        temperature=temperature_value
    )
    return {"reply": response.choices[0].message.content}