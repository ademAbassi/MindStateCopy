# ai/src/generic_agents/api/schema/agents.py
from pydantic import BaseModel, Field
from typing import Optional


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
    user_id: Optional[str] = None
    is_shared: bool = False
    can_edit: bool = True
    owner_name: Optional[str] = None

    class Config:
        orm_mode = True


class SelectAgent(BaseModel):
    user_id: str
    agent_id: str
    workspace_id: str | None = None


class AgentConfig(BaseModel):
    name: str
    description: str | None = None
    base_prompt: str = Field(alias="basePrompt")
    temperature: float = 0.7
    workspace_id: str | None = Field(default=None, alias="workspaceId")
    user_id: str | None = Field(default=None, alias="userId")

    class Config:
        allow_population_by_field_name = True


class AgentShareRequest(BaseModel):
    target_user_ids: list[str] = Field(default_factory=list, alias="targetUserIds")

    class Config:
        allow_population_by_field_name = True
