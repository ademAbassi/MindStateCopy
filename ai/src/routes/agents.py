from datetime import datetime

import openai
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing import Optional
from ai.src.data.db import get_db
from ai.src.data.models import Agent, UserModel, Conversation

router = APIRouter(prefix="/agents", tags=["Agents"])


class SelectAgent(BaseModel):
    user_id: str
    agent_id: str
    workspace_id: str | None = None

class AgentUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    base_prompt: Optional[str] = None
    temperature: Optional[float] = None
    client_id: Optional[str] = None
    workspace_id: Optional[str] = None


class AgentOut(BaseModel):
    id: int
    name: str
    description: Optional[str]
    base_prompt: str
    temperature: float
    client_id: Optional[str]
    workspace_id: Optional[str]

    class Config:
        orm_mode = True

@router.put("/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, payload: AgentUpdate, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)

    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    # Update only provided fields
    for field, value in payload.dict(exclude_unset=True).items():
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

@router.get("/user/{user_id}")
def list_agents_by_user(
    user_id: str,
    workspace_id: str | None = None,   # 🆕 query param
    db: Session = Depends(get_db)
):
    stmt = (
        select(Agent)
        .where(Agent.user_id == user_id)
    )

    if workspace_id:
        stmt = stmt.where(Agent.workspace_id == workspace_id)

    stmt = stmt.order_by(Agent.created_at.desc())

    records = db.scalars(stmt).all()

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
    user_id: str | None = Field(default=None, alias="userId")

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
        user_id=agent.user_id,
    )
    db.add(db_agent)

    db.commit()

    db.refresh(db_agent)
    return {"status": "ok", "id": db_agent.id}

'''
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
'''

@router.post("/{agent_id}/chat")
async def chat(
    agent_id: str,
    body: dict,
    model: str = "gpt-4o-mini",
    db: Session = Depends(get_db)
):
    if "user_id" not in body:
        raise HTTPException(status_code=400, detail="user_id is required")
    if "message" not in body:
        raise HTTPException(status_code=400, detail="message is required")

    # Allow model in body to override query parameter
    if "model" in body:
        model = body["model"]

    print(f"[CHAT] Agent: {agent_id}, Model: {model}")

    user_id: str = body["user_id"]
    user_message: str = body["message"]
    conversation_id: str | None = body.get("conversation_id")
    workspace_id: str | None = body.get("workspace_id")  # 🆕 get workspace

    # Get agent
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    base_prompt = agent.base_prompt or ""
    temperature_value = float(agent.temperature) if agent.temperature else 0.7

    response = openai.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": base_prompt},
            {"role": "user", "content": user_message},
        ],
        temperature=temperature_value,
    )

    ai_reply = response.choices[0].message.content

    message_block = {
        "user_entry": user_message,
        "assistant_entry": ai_reply,
    }

    if conversation_id:
        # Use existing conversation
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        if conversation.messages is None:
            conversation.messages = []

        # (Optionnel) on pourrait vérifier que user_id = conversation.user_id ici

        conversation.messages = conversation.messages + [message_block]
    else:
        # 🆕 NEW CONVERSATION: use workspace_id from body
        conversation = Conversation(
            user_id=user_id,
            agent_id=agent_id,
            client_id="mindstate",
            workspace_id=workspace_id or "mindstate1",  # fallback if needed
            title=user_message[:60],
            messages=[message_block],
        )
        db.add(conversation)

    db.commit()
    db.refresh(conversation)

    return {
        "conversation_id": conversation.id,
        "reply": ai_reply,
    }
