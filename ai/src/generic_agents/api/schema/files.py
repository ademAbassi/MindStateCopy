# ai/src/generic_agents/api/schema/files.py
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class WorkspaceFileBase(BaseModel):
    id: str
    workspace_id: str
    filename: str
    content_type: Optional[str] = None
    object_path: str
    uploaded_by: Optional[str] = None
    created_at: datetime
    file_size_bytes: Optional[int] = None

    class Config:
        orm_mode = True


class WorkspaceFileListResponse(BaseModel):
    files: list[WorkspaceFileBase]
    count: int  # total number of files

    class Config:
        orm_mode = True
