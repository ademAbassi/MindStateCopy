# import openai
# from fastapi import APIRouter
# from ai.src.data.db import database

# router = APIRouter(prefix="/agents", tags=["Agents"])

# @router.get("/")
# def list_agents():
#     return database.get_all_agents()


# class AgentConfig:
#     pass

# @router.post("/")
# def create_agent(agent: AgentConfig):
#     database.save_agent(agent)
#     return {"status": "ok"}

# @router.post("/{agent_id}/chat")
# def chat(agent_id: str, message: dict):
#     agent = database.get_agent(agent_id)
#     response = openai.chat.completions.create(
#         model="gpt-4o-mini",
#         messages=[
#             {"role": "system", "content": agent["basePrompt"]},
#             {"role": "user", "content": message["message"]},
#         ],
#         temperature=agent["temperature"]
#     )
#     return {"reply": response.choices[0].message.content}



from fastapi import APIRouter
from ai.src.data.db import database, agents, get_agent
from pydantic import BaseModel

router = APIRouter(prefix="/agents", tags=["Agents"])

@router.get("", include_in_schema=False)  # Retirer le slash final
async def list_agents():
    """Lister tous les agents"""
    rows = await database.fetch_all(agents.select())
    return [dict(r) for r in rows]


class AgentCreate(BaseModel):
    name: str
    description: str | None = None
    basePrompt: str
    temperature: float = 0.7
    clientId: str

@router.post("")
async def create_agent(agent: AgentCreate):
    query = agents.insert().values(
        name=agent.name,
        description=agent.description,
        base_prompt=agent.basePrompt,
        temperature=agent.temperature,
        client_id=agent.clientId,
    )
    last_id = await database.execute(query)
    new_agent = {**agent.dict(), "id": last_id}
    return new_agent


@router.post("/{agent_id}/chat")
async  def chat(agent_id: str, message: dict, model: str = "gpt-4o-mini"):
    """
    Simule une réponse du chatbot sans appel à OpenAI.
    """
    agent = await get_agent(agent_id)

    user_message = message.get("message", "")

    # Réponse simulée (tu peux la personnaliser)
    fake_reply = f"[Réponse simulée de {agent['name']}] : Je suis {agent['name']}, ton agent configuré. Tu as dit : '{user_message}'"

    return {"reply": fake_reply}

