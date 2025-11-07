import openai
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException

from ai.src.data.db import (
    get_all_agents,
    save_agent,
    get_agent as fetch_agent,
)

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
async def list_agents():
    records = await get_all_agents()
    return [dict(agent) for agent in records]

class Settings(BaseModel):
    api_key: str
    timeout: int

class AgentConfig(BaseModel):
    name: str
    description: str | None = None
    base_prompt: str = Field(alias="basePrompt")
    temperature: float = 0.7
    client_id: str | None = Field(default=None, alias="clientId")

    class Config:
        allow_population_by_field_name = True

@router.post("/", response_model=None)
async def create_agent(agent: AgentConfig):
    agent_id = await save_agent(agent.dict())
    return {"status": "ok", "id": agent_id}


@router.post("/{agent_id}/chat")
async def chat(agent_id: str, message: dict, model: str = "gpt-4o-mini"):
    agent = await fetch_agent(agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    agent = dict(agent)

    if "message" not in message:
        raise HTTPException(status_code=400, detail="Message content required")

    temperature = agent.get("temperature")
    try:
        temperature_value = float(temperature) if temperature is not None else 0.7
    except (TypeError, ValueError):
        temperature_value = 0.7

    base_prompt = agent.get("base_prompt", "")

    response = openai.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": base_prompt},
            {"role": "user", "content": message["message"]},
        ],
        temperature=temperature_value
    )
    return {"reply": response.choices[0].message.content}
