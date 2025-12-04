# ai/src/generic_agents/routes/workspaces.py
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException,UploadFile, File
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from datetime import datetime
from ai.src.data.db import get_db
from ai.src.data.models import Client, Workspace, WorkspaceFile
from sqlalchemy import func
from typing import Optional
from ai.src.agents.recruiter.services.workspace_file_service import WorkspaceFileService
import io
from fastapi.responses import StreamingResponse
router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


class WorkspaceFileBase(BaseModel):
    id: str
    workspace_id: str
    filename: str
    content_type: Optional[str] = None
    object_path: str
    uploaded_by: Optional[str] = None
    created_at: datetime

    class Config:
        orm_mode = True


class WorkspaceFileListResponse(BaseModel):
    files: list[WorkspaceFileBase]
    count: int  # 🔹 total number of files
    class Config:
        orm_mode = True

class WorkspaceIn(BaseModel):
    name: str
    description: str | None = None
    user_id: str


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    user_id: str | None = None
    documents: int | None = None  # 🔹 NEW
    class Config:
        orm_mode = True


def serialize_workspace(ws: Workspace, file_count: int = 0) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "user_id": ws.user_id,
        "documents": file_count,  # 🔹 expose count here
    }


@router.post("", response_model=WorkspaceOut)
def create_workspace(ws: WorkspaceIn, db: Session = Depends(get_db)):
    workspace_id = str(uuid4())
    record = Workspace(
        id=workspace_id,
        name=ws.name,
        description=ws.description,
        user_id=ws.user_id,   # NEW
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return serialize_workspace(record)



@router.get("", response_model=dict)
def list_workspaces(
    user_id: str | None = None,
    db: Session = Depends(get_db),
):
    # 1) Load all workspaces for this user
    query = select(Workspace).order_by(Workspace.created_at.desc())

    if user_id:
        query = query.where(Workspace.user_id == user_id)

    records: list[Workspace] = db.scalars(query).all()

    if not records:
        return {"workspaces": []}

    # 2) Build a list of workspace IDs
    ws_ids = [ws.id for ws in records]

    # 3) Query counts of files per workspace (one query, grouped)
    counts_query = (
        select(WorkspaceFile.workspace_id, func.count(WorkspaceFile.id))
        .where(WorkspaceFile.workspace_id.in_(ws_ids))
        .group_by(WorkspaceFile.workspace_id)
    )

    counts_result = db.execute(counts_query).all()

    # 4) Map workspace_id -> count
    counts_map: dict[str, int] = {wid: cnt for (wid, cnt) in counts_result}

    # 5) Serialize with file_count (default 0 if no files)
    return {
        "workspaces": [
            serialize_workspace(ws, counts_map.get(ws.id, 0))
            for ws in records
        ]
    }



@router.post("/select")
def select_workspace(workspace_id: str, db: Session = Depends(get_db)):
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")
    db.commit()
    return {"ok": True, "workspace_id": workspace_id}

@router.patch("/{workspace_id}", response_model=WorkspaceOut)
def update_workspace(workspace_id: str, payload: WorkspaceIn, db: Session = Depends(get_db)):
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    ws.name = payload.name
    ws.description = payload.description
    ws.user_id = payload.user_id

    db.commit()
    db.refresh(ws)
    return serialize_workspace(ws)

@router.delete("/{workspace_id}", response_model=dict)
def delete_workspace(workspace_id: str, db: Session = Depends(get_db)):
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    db.delete(ws)
    db.commit()
    return {"message": "Workspace deleted successfully", "id": workspace_id}

@router.post("/{workspace_id}/files", response_model=WorkspaceFileBase)
def upload_workspace_file(
    workspace_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    return WorkspaceFileService.upload_file_to_workspace(
        db=db,
        workspace_id=workspace_id,
        file=file,
        uploaded_by=None,
    )


@router.get("/{workspace_id}/files", response_model=WorkspaceFileListResponse)
def list_workspace_files(
    workspace_id: str,
    db: Session = Depends(get_db),
):
    files = WorkspaceFileService.list_workspace_files(db, workspace_id)
    return {
        "files": files,
        "count": len(files),  # 🔹 add count here
    }


@router.delete(
    "/{workspace_id}/files/{file_id}",
    status_code=204,
)
def delete_workspace_file(
    workspace_id: str,
    file_id: str,
    db: Session = Depends(get_db),
):
    """
    Delete a specific file from a workspace (DB + MinIO).
    """
    WorkspaceFileService.delete_workspace_file(
        db=db,
        workspace_id=workspace_id,
        file_id=file_id,
    )
    return

@router.get("/{workspace_id}/files/{file_id}/download")
def download_workspace_file(
    workspace_id: str,
    file_id: str,
    db: Session = Depends(get_db),
):
    """
    Download a specific file from a workspace (any file type).
    """
    ws_file = WorkspaceFileService.get_workspace_file(db, workspace_id, file_id)
    content = WorkspaceFileService.load_workspace_file_content(ws_file)

    media_type = ws_file.content_type or "application/octet-stream"

    return StreamingResponse(
        io.BytesIO(content),
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{ws_file.filename}"'
        },
    )