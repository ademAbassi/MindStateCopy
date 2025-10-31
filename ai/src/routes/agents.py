import openai
from fastapi import APIRouter, HTTPException
from ai.src.db import database

router = APIRouter(prefix="/agents", tags=["Agents"])

@router.get("/")
def list_agents():
    return database.get_all_agents()


class AgentConfig:
    pass


@router.post("/")
def create_agent(agent: AgentConfig):
    database.save_agent(agent)
    return {"status": "ok"}

@router.post("/{agent_id}/chat")
def chat(agent_id: str, message: dict):
    agent = database.get_agent(agent_id)
    response = openai.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": agent["basePrompt"]},
            {"role": "user", "content": message["message"]},
        ],
        temperature=agent["temperature"]
    )
    return {"reply": response.choices[0].message.content}
