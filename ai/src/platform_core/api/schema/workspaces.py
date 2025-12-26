# ai/src/platform_core/api/schema/workspaces.py
from typing import Optional

from pydantic import BaseModel


class WorkspaceIn(BaseModel):
    name: str
    description: str | None = None
    user_id: str
    default: Optional[bool] = False


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    user_id: str | None = None
    documents: int | None = None  # NEW

    class Config:
        orm_mode = True