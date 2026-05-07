from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class TeamCreate(BaseModel):
    name: str
    description: Optional[str] = None
    user_id: str = Field(alias="userId")
    workspace_id: Optional[str] = Field(default=None, alias="workspaceId")

    class Config:
        populate_by_name = True


class TeamUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class TeamMemberCreate(BaseModel):
    agent_id: int = Field(alias="agentId")
    position_x: float = Field(default=0.0, alias="positionX")
    position_y: float = Field(default=0.0, alias="positionY")
    role: Optional[str] = None
    execution_order: int = Field(default=0, alias="executionOrder")

    class Config:
        populate_by_name = True


class TeamConnectionCreate(BaseModel):
    from_member_id: int = Field(alias="fromMemberId")
    to_member_id: int = Field(alias="toMemberId")

    class Config:
        populate_by_name = True


class TeamMemberOut(BaseModel):
    id: int
    agent_id: int
    agent_name: Optional[str] = None
    agent_description: Optional[str] = None
    position_x: float
    position_y: float
    role: Optional[str] = None
    execution_order: int = 0


class TeamConnectionOut(BaseModel):
    id: int
    from_member_id: int
    to_member_id: int


class TeamOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    user_id: str
    workspace_id: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TeamFullOut(TeamOut):
    members: List[TeamMemberOut] = []
    connections: List[TeamConnectionOut] = []


class TeamShareRequest(BaseModel):
    target_user_ids: List[str] = Field(default_factory=list, alias="targetUserIds")

    class Config:
        populate_by_name = True


class LayoutMember(BaseModel):
    agent_id: int = Field(alias="agentId")
    position_x: float = Field(alias="positionX")
    position_y: float = Field(alias="positionY")
    role: Optional[str] = None
    execution_order: int = Field(default=0, alias="executionOrder")

    class Config:
        populate_by_name = True


class LayoutConnection(BaseModel):
    from_agent_id: int = Field(alias="fromAgentId")
    to_agent_id: int = Field(alias="toAgentId")

    class Config:
        populate_by_name = True


class TeamLayoutSave(BaseModel):
    members: List[LayoutMember]
    connections: List[LayoutConnection]
