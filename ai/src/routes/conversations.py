# ai/src/routes/conversations.py
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
#from ...main import get_db

router = APIRouter(prefix="/conversations", tags=["Conversations"])

@router.get("")
def list_conversations(client_id: str, workspace_id: str | None = None,
                       limit: int = Query(20, le=100),
                       #db: Session = Depends(get_db)
                       ):
    # TODO: query from your messages table (or vector store + metadata)
    return {"items": [], "limit": limit, "client_id": client_id, "workspace_id": workspace_id}
