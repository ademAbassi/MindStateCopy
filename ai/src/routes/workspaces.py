from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import Client, Workspace

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


class WorkspaceIn(BaseModel):
    name: str
    description: str | None = None
    user_id: str


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    user_id: str | None = None

    class Config:
        orm_mode = True


def serialize_workspace(ws: Workspace) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "user_id": ws.user_id,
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
def list_workspaces(user_id: str | None = None, db: Session = Depends(get_db)):
    query = select(Workspace).order_by(Workspace.created_at.desc())

    if user_id:
        query = query.where(Workspace.user_id == user_id)

    records = db.scalars(query).all()
    return {"workspaces": [serialize_workspace(r) for r in records]}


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
