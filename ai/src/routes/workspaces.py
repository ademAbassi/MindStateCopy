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
    client_id: str | None = None
    user_id: str


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    client_id: str | None = None
    user_id: str | None = None

    class Config:
        orm_mode = True


def serialize_workspace(ws: Workspace) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "client_id": ws.client_id,
        "user_id": ws.user_id,
    }


@router.post("", response_model=WorkspaceOut)
def create_workspace(ws: WorkspaceIn, db: Session = Depends(get_db)):
    workspace_id = str(uuid4())
    record = Workspace(
        id=workspace_id,
        name=ws.name,
        description=ws.description,
        client_id=ws.client_id,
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
def select_workspace(client_id: str, workspace_id: str, db: Session = Depends(get_db)):
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    client = db.get(Client, client_id)
    if not client:
        client = Client(id=client_id, name=client_id)
        db.add(client)

    client.selected_workspace_id = workspace_id
    db.commit()
    return {"ok": True, "client_id": client_id, "workspace_id": workspace_id}