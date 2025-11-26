from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import Conversation

router = APIRouter(prefix="/conversations", tags=["Conversations"])


def serialize_conversation(conv):
    messages = conv.messages or []

    # Safely extract last message from JSONB array
    if messages:
        last = messages[-1]
        last_message = last.get("assistant_entry") or last.get("user_entry")
    else:
        last_message = None

    return {
        "id": conv.id,
        "user_id": conv.user_id,
        "client_id": conv.client_id,
        "workspace_id": conv.workspace_id,
        "agent_id": conv.agent_id,
        "title": conv.title,
        "last_message": last_message,  # derived
        "messages_count": len(messages),
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
    }


@router.get("")
def list_conversations(
    client_id: str, # FIXME move to users table
    user_id: str,   # ⭐ add this
    workspace_id: str | None = None,
    limit: int = Query(20, le=100),
    db: Session = Depends(get_db)
):
    stmt = select(Conversation).where(
        Conversation.client_id == client_id,
        Conversation.user_id == user_id    # ⭐ filter here
    )

    if workspace_id:
        stmt = stmt.where(Conversation.workspace_id == workspace_id)
    stmt = stmt.order_by(Conversation.created_at.desc()).limit(limit)

    records = db.scalars(stmt).all()
    return {
        "conversations": [serialize_conversation(r) for r in records],
        "limit": limit,
        "client_id": client_id,
        "user_id": user_id,
        "workspace_id": workspace_id,
    }


@router.get("/{conversation_id}/messages")
def list_conversation_messages(
    conversation_id: str,
    db: Session = Depends(get_db)
):
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    return {
        "conversation_id": conv.id,
        "agent_id": conv.agent_id,
        "messages": conv.messages or [],
    }

@router.delete("/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db)
):
    conv = db.get(Conversation, conversation_id)

    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    db.delete(conv)
    db.commit()

    return {"message": "Conversation deleted", "id": conversation_id}
