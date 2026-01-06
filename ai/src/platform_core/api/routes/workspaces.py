# ai/src/platform_core/routes/workspaces.py
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.api.schema.workspaces import WorkspaceOut, WorkspaceIn
from ai.src.platform_core.db.models import Workspace, Agent, UserModel
from ai.src.generic_agents.db.models import WorkspaceFile


router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


def serialize_workspace(ws: Workspace, file_count: int = 0, agent_count: int = 0) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
        "user_id": ws.user_id,
        "documents": file_count,
        "agents": agent_count,
    }

def serialize_workspace_minimal(ws: Workspace) -> dict:
    """
    Minimal workspace payload — intentionally excludes agent/document counts.
    """
    return {
        "id": ws.id,
        "name": ws.name,
        "description": ws.description,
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
            db.add(user)
            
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

# MOVED UP
@router.get("/default", response_model=dict)
def get_default_workspace(user_id: str, db: Session = Depends(get_db)):
    """
    Return the user's default workspace (minimal fields only).
    Response: {"workspace": {...}} or {"workspace": None}
    """
    # load user
    user: UserModel | None = db.get(UserModel, user_id)
    if not user or not user.default_workspace_id:
        return {"workspace": None}

    ws: Workspace | None = db.get(Workspace, user.default_workspace_id)
    if not ws:
        return {"workspace": None}

    return {"workspace": serialize_workspace_minimal(ws)}


@router.get("/{workspace_id}", response_model=dict)
def get_workspace_by_id(workspace_id: str, db: Session = Depends(get_db)):
    """
    Get a specific workspace by ID (minimal details).
    """
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return serialize_workspace_minimal(ws)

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