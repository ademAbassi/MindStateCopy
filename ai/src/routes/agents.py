import openai
from pydantic import BaseModel
from typing import Dict, Any
from fastapi import APIRouter
from ai.src.data.db import database

router = APIRouter(prefix="/agents", tags=["Agents"])

class DefaultModelIn(BaseModel):
    scope: str           # "agent" | "workspace"
    scope_id: str
    model: str

class SelectAgent(BaseModel):
    client_id: str
    agent_id: str
    workspace_id: str | None = None

@router.post("/select")
def select_agent(payload: SelectAgent): # , db: Session = Depends(get_db)):
    # persist selection (e.g., in user profile or client settings table)
    return {"ok": True, "selection": payload.dict()}

@router.get("/")
def list_agents():
    return database.get_all_agents()

class Settings(BaseModel):
    api_key: str
    timeout: int

class AgentConfig(BaseModel):
    name: str
    parameters: Dict[str, Any]

@router.post("/", response_model=None)
def create_agent(agent: AgentConfig):
    database.save_agent(agent)
    return {"status": "ok"}


@router.post("/{agent_id}/chat")
def chat(agent_id: str, message: dict, model: str = "gpt-4o-mini"):
    agent = database.get_agent(agent_id)
    response = openai.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": agent["basePrompt"]},
            {"role": "user", "content": message["message"]},
        ],
        temperature=agent["temperature"]
    )
    return {"reply": response.choices[0].message.content}
