# ai/src/generic_agents/services/agent_service.py
from sqlalchemy.orm import Session

from ai.src.data.models import Agent
from ai.src.generic_agents.routes.prompt import BasePrompts


def ensure_agent(
    db: Session,
    agent_id: str,
    workspace_id: str,
    user_id: str,
    message: str
) -> Agent:
    """ Ensure an agent exists, creating it if necessary """
    agent = db.get(Agent, agent_id)
    
    if not agent:
        # Agent does not exist → auto-create it in the workspace
        agent = Agent(
            name=f"Agent - {message[:30]}",
            description="Auto-created from first user message",
            base_prompt=BasePrompts.system_prompt() + message,
            temperature=0.7,
            client_id="mindstate",
            workspace_id=workspace_id,
            user_id=user_id,
        )
        db.add(agent)
        db.flush()  # get new agent.id
        print(f"[CHAT] Auto-created agent {agent.id} in workspace {workspace_id}")
    
    return agent
