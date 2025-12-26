# ai/src/generic_agents/routes/workspaces.py
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from datetime import datetime
from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Workspace, Agent
from ai.src.generic_agents.db.models import WorkspaceFile

from typing import Optional
from ai.src.agents.recruiter.services.workspace_file_service import WorkspaceFileService
import io
from fastapi.responses import StreamingResponse
from ai.src.platform_core.db.models import UserModel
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
    count: int  # total number of files

    class Config:
        orm_mode = True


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


def serialize_workspace(ws: Workspace, file_count: int = 0, agent_count: int = 0) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "user_id": ws.user_id,
        "documents": file_count,
        "agents": agent_count,
    }


@router.post("", response_model=WorkspaceOut)
def create_workspace(ws: WorkspaceIn, db: Session = Depends(get_db)):
    workspace_id = str(uuid4())

    # 1️⃣ Create workspace
    record = Workspace(
        id=workspace_id,
        name=ws.name,
        description=ws.description,
        user_id=ws.user_id,
    )
    db.add(record)
    db.flush()  # 👈 important: get workspace id without committing yet

    # 2️⃣ If default == True → update user's default_workspace_id
    if ws.default is True:
        user = db.query(UserModel).filter(UserModel.id == ws.user_id).first()
        if user:
            user.default_workspace_id = workspace_id
        # if user doesn't exist → silently ignore (or raise if you prefer)

    # 3️⃣ Commit once
    db.commit()
    db.refresh(record)

    return serialize_workspace(record)


@router.get("", response_model=dict)
def list_workspaces(user_id: str | None = None, db: Session = Depends(get_db)):
    query = select(Workspace).order_by(Workspace.created_at.desc())
    if user_id:
        query = query.where(Workspace.user_id == user_id)

    records: list[Workspace] = db.scalars(query).all()
    if not records:
        return {"workspaces": []}

    ws_ids = [ws.id for ws in records]

    # file counts per workspace
    files_counts_query = (
        select(WorkspaceFile.workspace_id, func.count(WorkspaceFile.id))
        .where(WorkspaceFile.workspace_id.in_(ws_ids))
        .group_by(WorkspaceFile.workspace_id)
    )
    files_counts_result = db.execute(files_counts_query).all()
    files_map: dict[str, int] = {wid: cnt for (wid, cnt) in files_counts_result}

    # agent counts per workspace
    agents_counts_query = (
        select(Agent.workspace_id, func.count(Agent.id))
        .where(Agent.workspace_id.in_(ws_ids))
        .group_by(Agent.workspace_id)
    )
    agents_counts_result = db.execute(agents_counts_query).all()
    agents_map: dict[str, int] = {wid: cnt for (wid, cnt) in agents_counts_result}

    return {
        "workspaces": [
            serialize_workspace(
                ws,
                file_count=files_map.get(ws.id, 0),
                agent_count=agents_map.get(ws.id, 0),
            )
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


# ---------------- Nouvelle route pour suppression multiple ----------------
@router.delete("/bulk", response_model=dict)
def delete_workspaces_bulk(
    workspace_ids: list[str] | None = None,
    user_id: str | None = None,
    db: Session = Depends(get_db),
):
    """
    Supprime plusieurs workspaces à la fois.
    - Si `workspace_ids` est fourni, supprime ces workspaces précis.
    - Si `workspace_ids` est None et `user_id` fourni, supprime tous les workspaces de l'utilisateur.
    """
    if workspace_ids is None:
        if not user_id:
            raise HTTPException(
                status_code=400,
                detail="user_id required to delete all workspaces if no workspace_ids provided"
            )
        workspaces = db.scalars(select(Workspace).where(Workspace.user_id == user_id)).all()
    else:
        workspaces = db.scalars(select(Workspace).where(Workspace.id.in_(workspace_ids))).all()

    if not workspaces:
        return {"message": "No workspaces to delete"}

    for ws in workspaces:
        db.delete(ws)
    db.commit()

    return {"message": f"{len(workspaces)} workspaces deleted successfully"}
# -------------------------------------------------------------------------


@router.post("/{workspace_id}/files", response_model=WorkspaceFileBase)
def upload_workspace_file(workspace_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    return WorkspaceFileService.upload_file_to_workspace(
        db=db,
        workspace_id=workspace_id,
        file=file,
        uploaded_by=None,
    )


@router.get("/{workspace_id}/files", response_model=WorkspaceFileListResponse)
def list_workspace_files(workspace_id: str, db: Session = Depends(get_db)):
    files = WorkspaceFileService.list_workspace_files(db, workspace_id)
    return {
        "files": files,
        "count": len(files),
    }


@router.delete("/{workspace_id}/files/{file_id}", status_code=204)
def delete_workspace_file(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    WorkspaceFileService.delete_workspace_file(
        db=db,
        workspace_id=workspace_id,
        file_id=file_id,
    )
    return


@router.get("/{workspace_id}/files/{file_id}/download")
def download_workspace_file(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    ws_file = WorkspaceFileService.get_workspace_file(db, workspace_id, file_id)
    content = WorkspaceFileService.load_workspace_file_content(ws_file)

    media_type = ws_file.content_type or "application/octet-stream"

    return StreamingResponse(
        io.BytesIO(content),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{ws_file.filename}"'},
    )
