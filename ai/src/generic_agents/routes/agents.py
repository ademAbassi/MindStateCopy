# ai/src/generic_agents/routes/agents.py
from datetime import datetime
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Optional

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import Conversation
from ai.src.platform_core.db.models import Agent, UserModel

from ai.src.generic_agents.services import chat_service
from ai.src.generic_agents.services import agent_service
from ai.src.platform_core.services import workspace_service
from ai.src.generic_agents.services import conversation_service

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

from sqlalchemy import select, func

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
    file_id: Optional[str] = Form(None),           # NEW: workspace file ID
    file_content_type: Optional[str] = Form(None), # NEW: file content type
    enable_web_search: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Accepts:
    - text message
    - optional file (PDF, txt, CSV, images, etc.)
    - metadata via Form(...)
    """
    # Normalize empty strings to None
    workspace_id = workspace_id if workspace_id else None
    conversation_id = conversation_id if conversation_id else None
    file_id = file_id if file_id else None           # NEW
    file_content_type = file_content_type if file_content_type else None  # NEW

    print(
        f"[CHAT] Agent: {agent_id}, Model: {model}, "
        f"Workspace: {workspace_id or 'AUTO'}, File: {file.filename if file else 'None'}"
    )

    # 1) Ensure workspace exists
    workspace = workspace_service.ensure_workspace(db, workspace_id, user_id, message)

    # 2) Ensure agent exists
    agent = agent_service.ensure_agent(db, agent_id, workspace.id, user_id, message)

    # 3) Build system prompt
    system_prompt = chat_service.build_system_prompt(agent, enable_web_search)

    # 4) Load conversation history if continuing existing conversation
    if conversation_id:
        existing_conversation = db.get(Conversation, conversation_id)
        if existing_conversation:
            # Build messages with conversation history
            messages = conversation_service.build_conversation_history(
                existing_conversation, 
                system_prompt
            )
        else:
            # Conversation not found, start fresh
            messages = [{"role": "system", "content": system_prompt}]
    else:
        # New conversation, start fresh
        messages = [{"role": "system", "content": system_prompt}]

    # 5) Handle file upload if present
    file_data = await chat_service.handle_file_upload(file) if file else None

    # 6) Add current user message (with optional file) to messages
    user_content = [{"type": "text", "text": message}]
    if file_data:
        user_content.append({
            "type": "file",
            "file": {
                "file_id": file_data["file_id"],
            },
        })
    messages.append({"role": "user", "content": user_content})

    # 7) Get AI response
    ai_reply = await chat_service.get_ai_response(
        model=model,
        messages=messages,
        temperature=float(agent.temperature or 0.7),
        enable_web_search=enable_web_search,
        file_data=file_data
    )

    # NEW: Build file_info for storage (using workspace file info from frontend)
    file_info = None
    if file and file_id:
        file_info = {
            "id": file_id,
            "filename": file.filename,
            "content_type": file_content_type or file.content_type,
        }

    # 8) Save conversation with file info
    conversation = conversation_service.save_message(
        db=db,
        conversation_id=conversation_id,
        agent_id=str(agent.id),
        user_id=user_id,
        workspace_id=workspace.id,
        message=message,
        ai_reply=ai_reply,
        file_info=file_info  # CHANGED: from file_name to file_info
    )

    # Refresh to get latest state
    db.refresh(agent)
    db.refresh(workspace)

    return {
        "conversation_id": conversation.id,
        "reply": ai_reply,
        "agent_id": agent.id,
        "workspace_id": workspace.id,
    }