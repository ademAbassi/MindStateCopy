# ai/src/routes/workspaces.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
#from ...main import get_db

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])

class WorkspaceIn(BaseModel):
    name: str
    description: str | None = None

@router.post("")
def create_workspace(ws: WorkspaceIn): #, db: Session = Depends(get_db)):
    # TODO persist
    return {"id": "ws_123", "name": ws.name, "description": ws.description}

@router.get("")
def list_workspaces(): # db: Session = Depends(get_db)):
    return {"workspaces": [{"id": "ws_123", "name": "Default"}]}

@router.post("/select")
def select_workspace(client_id: str, workspace_id: str): #, db: Session = Depends(get_db)):
    # TODO persist selection
    return {"ok": True, "client_id": client_id, "workspace_id": workspace_id}
