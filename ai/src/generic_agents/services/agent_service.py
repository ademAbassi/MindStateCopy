# ai/src/generic_agents/services/agent_service.py
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ai.src.platform_core.db.models import Agent, Client
from ai.src.generic_agents.prompt import BasePrompts
from ai.src.generic_agents.utils.logger import log


def ensure_agent(
    db: Session,
    agent_id: str,
    workspace_id: str,
    user_id: str,
) -> Agent:
    """ Ensure an agent exists, using default agent if none specified """
    
    # 1. If valid agent_id provided (not "0", "null", empty), try to use it
    if agent_id and agent_id not in ("0", "null", "None", ""):
        try:
            agent = db.get(Agent, int(agent_id))
            if agent:
                log.info(f"[AGENT_SERVICE] Using existing agent: {agent.id}")
                return agent
        except (ValueError, TypeError):
            log.info(f"[AGENT_SERVICE] Invalid agent_id: {agent_id}, will use default")
    
    # 2. No valid agent → use workspace default agent
    log.info(f"[AGENT_SERVICE] Looking for default agent in workspace: {workspace_id}")
    default_agent = db.query(Agent).filter(
        Agent.workspace_id == workspace_id,
        Agent.name == "Default Agent"
    ).first()
    
    if default_agent:
        log.info(f"[AGENT_SERVICE] Using workspace default agent: {default_agent.id}")
        return default_agent
    
    # 3. Default doesn't exist → create it ONCE for this workspace
    log.info(f"[AGENT_SERVICE] Creating default agent for workspace: {workspace_id}")
    
    # Ensure Mindstate client exists
    client = db.query(Client).filter(Client.name == "Mindstate").first()
    if not client:
        try:
            client = Client(
                name="Mindstate",
                prompt="#7A1ECB"
            )
            db.add(client)
            db.commit()
            db.refresh(client)
        except IntegrityError:
            db.rollback()
            client = db.query(Client).filter(Client.name == "Mindstate").first()
            
    default_agent = Agent(
        name="Default Agent",
        description="Workspace default assistant",
        base_prompt=BasePrompts.system_prompt(),
        temperature=0.7,
        workspace_id=workspace_id,
        user_id=user_id,
        client_id=client.id if client else None,
    )
    db.add(default_agent)
    db.flush()
    log.info(f"[AGENT_SERVICE] Created default agent: {default_agent.id}")
    
    return default_agent
