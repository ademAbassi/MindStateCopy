from datetime import datetime

import openai
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException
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


@router.post("/{agent_id}/chat")
async def chat(
    agent_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    model: str = Form("gpt-4o-mini"),
    conversation_id: Optional[str] = Form(None),
    workspace_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db)
):
    """
    Accepts:
    - text message
    - optional file (PDF, txt, CSV, images, etc.)
    - metadata via Form(...)
    """

    print(f"[CHAT] Agent: {agent_id}, Model: {model}, File: {file.filename if file else 'None'}")

    # Get agent
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    base_prompt = agent.base_prompt or ""
    temperature_value = float(agent.temperature or 0.7)

    # Prepare OpenAI message payload
    openai_msgs = [
        {"role": "system", "content": base_prompt},
    ]

    # User message
    user_content = [{"type": "text", "text": message}]

    # If a file is attached, add it to the OpenAI input
    if file:
        print(f"Uploading file to OpenAI: {file.filename}")

        file_bytes = await file.read()

        uploaded = openai.files.create(
            file=(file.filename, file_bytes, file.content_type or "application/pdf"),
            purpose="assistants"
        )

        user_content.append({
            "type": "file",
            "file": {
                "file_id": uploaded.id
            }
        })

    openai_msgs.append({"role": "user", "content": user_content})

    # -------- OpenAI Request --------
    response = openai.chat.completions.create(
        model=model,
        messages=openai_msgs,
        temperature=temperature_value
    )

    ai_reply = response.choices[0].message.content

    # -------- Save message to DB --------
    message_block = {
        "user_entry": message,
        "assistant_entry": ai_reply,
        "file_name": file.filename if file else None,
    }

    if conversation_id:
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        conversation.messages = (conversation.messages or []) + [message_block]

    else:
        conversation = Conversation(
            user_id=user_id,
            agent_id=agent_id,
            client_id="mindstate",
            workspace_id=workspace_id or "mindstate1",
            title=message[:60],
            messages=[message_block],
        )
        db.add(conversation)

    db.commit()
    db.refresh(conversation)

    return {
        "conversation_id": conversation.id,
        "reply": ai_reply,
    }
