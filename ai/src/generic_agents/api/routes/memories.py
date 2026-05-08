from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import UserMemory
from ai.src.generic_agents.services.memory_service import create_memory, list_memories


router = APIRouter(prefix="/memories", tags=["Assistant Memory"])


class MemoryCreate(BaseModel):
    user_id: str
    content: str = Field(..., min_length=2, max_length=800)
    type: str = "preference"
    client_id: Optional[str] = None
    workspace_id: Optional[str] = None
    agent_id: Optional[str] = None
    confidence: float = 1.0


class MemoryUpdate(BaseModel):
    content: Optional[str] = Field(None, min_length=2, max_length=800)
    type: Optional[str] = None
    is_active: Optional[bool] = None


def _serialize(memory: UserMemory) -> dict:
    return {
        "id": memory.id,
        "user_id": memory.user_id,
        "client_id": memory.client_id,
        "workspace_id": memory.workspace_id,
        "agent_id": memory.agent_id,
        "type": memory.type,
        "content": memory.content,
        "confidence": memory.confidence,
        "source_conversation_id": memory.source_conversation_id,
        "last_used_at": memory.last_used_at.isoformat() if memory.last_used_at else None,
        "is_active": memory.is_active,
        "created_at": memory.created_at.isoformat() if memory.created_at else None,
        "updated_at": memory.updated_at.isoformat() if memory.updated_at else None,
    }


@router.get("/user/{user_id}")
def get_user_memories(
    user_id: str,
    client_id: Optional[str] = None,
    workspace_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    include_inactive: bool = False,
    limit: int = Query(100, ge=1, le=300),
    db: Session = Depends(get_db),
):
    memories = list_memories(
        db,
        user_id=user_id,
        client_id=client_id,
        workspace_id=workspace_id,
        agent_id=agent_id,
        include_inactive=include_inactive,
        limit=limit,
    )
    return {"items": [_serialize(memory) for memory in memories]}


@router.post("")
def add_memory(payload: MemoryCreate, db: Session = Depends(get_db)):
    try:
        memory = create_memory(
            db,
            user_id=payload.user_id,
            client_id=payload.client_id,
            workspace_id=payload.workspace_id,
            agent_id=payload.agent_id,
            memory_type=payload.type,
            content=payload.content,
            confidence=payload.confidence,
        )
        return _serialize(memory)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/{memory_id}")
def update_memory(memory_id: int, payload: MemoryUpdate, db: Session = Depends(get_db)):
    memory = db.get(UserMemory, memory_id)
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")

    if payload.content is not None:
        memory.content = payload.content.strip()
    if payload.type is not None:
        memory.type = payload.type
    if payload.is_active is not None:
        memory.is_active = payload.is_active
    memory.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(memory)
    return _serialize(memory)


@router.delete("/{memory_id}")
def delete_memory(memory_id: int, user_id: str, db: Session = Depends(get_db)):
    memory = db.get(UserMemory, memory_id)
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    if memory.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    memory.is_active = False
    memory.updated_at = datetime.utcnow()
    db.commit()
    return {"ok": True}
