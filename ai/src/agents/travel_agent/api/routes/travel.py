from fastapi import APIRouter, Depends, Form, Query, HTTPException, Body
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ...services.travel import (
    create_conversation,
    get_conversation,
    list_conversations,
    run_travel_agent_with_history,
    get_session_history_messages
)
from ...api.schemas.travel_agent import (
    ChatRequest,
    ChatResponse,
    ConversationResponse,
    ConversationListResponse,
    HistoryResponse,
    Message
)
from ...utils.logger import log

from ...api.schemas.client import ClientCreate, ClientResponse, ClientUpdate
from ...services.client import (
    list_clients,
    create_client, delete_client, update_client,
)


router = APIRouter(prefix="/api/travel", tags=["Travel Agent"])



@router.get("/clients", response_model=list[ClientResponse])
def get_clients(
    user_id: str = Query(..., description="ID of the user to fetch clients for"),
    db: Session = Depends(get_db),
):
    return list_clients(db, user_id)


@router.post("/clients", response_model=ClientResponse)
def add_client(
    payload: ClientCreate,
    db: Session = Depends(get_db),
):
    return create_client(db, payload)


@router.put("/clients/{client_id}", response_model=ClientResponse)
def update_existing_client(
    client_id: str,
    payload: ClientUpdate,
    db: Session = Depends(get_db),
):
    db_client = update_client(db, client_id, payload)
    if not db_client:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Client not found")
    return db_client


@router.delete("/clients/{client_id}", status_code=204)
def delete_existing_client(
    client_id: str,
    db: Session = Depends(get_db),
):
    success = delete_client(db, client_id)
    if not success:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Client not found")
    return None


@router.post("/chat", response_model=ChatResponse)
def start_chat(
        payload: ChatRequest = Body(...),
        db: Session = Depends(get_db),
):
    """Start a new travel conversation."""
    log.info(f"[TRAVEL_ROUTES] Starting new conversation for user: {payload.user_id}")

    # Create conversation in DB
    conversation = create_conversation(
        user_id=payload.user_id,
        title=payload.message,
        db=db
    )

    # Run the agent
    ai_reply = run_travel_agent_with_history(
        conversation_id=conversation.id,
        message=payload.message,
        db=db
    )

    return ChatResponse(
        conversation_id=str(conversation.id),
        response=ai_reply
    )


@router.post("/chat/{conversation_id}", response_model=ChatResponse)
def continue_chat(
        conversation_id: str,
        user_id: str = Form(...),
        message: str = Form(...),
        db: Session = Depends(get_db),
):
    """Continue an existing travel conversation."""
    log.info(f"[TRAVEL_ROUTES] Continuing conversation: {conversation_id}")

    # Verify conversation exists
    try:
        get_conversation(conversation_id, user_id, db)
    except ValueError:
        raise HTTPException(status_code=404, detail="Conversation not found")

    ai_reply = run_travel_agent_with_history(
        conversation_id=conversation_id,
        message=message,
        db=db
    )

    return ChatResponse(
        conversation_id=str(conversation_id),
        response=ai_reply
    )


@router.get("/conversations", response_model=ConversationListResponse)
def get_conversations(
        user_id: str = Query(...),
        limit: int = Query(20, ge=1, le=100),
        offset: int = Query(0, ge=0),
        db: Session = Depends(get_db),
):
    """List conversations for a user."""
    log.info(f"[TRAVEL_ROUTES] Listing conversations for user: {user_id}")

    conversations, total = list_conversations(user_id, db, limit, offset)

    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=str(conv.id),
                user_id=conv.user_id,
                title=conv.title,
                created_at=conv.created_at,
                updated_at=conv.updated_at
            )
            for conv in conversations
        ],
        total=total,
        limit=limit,
        offset=offset
    )


@router.get("/conversations/{conversation_id}/messages", response_model=HistoryResponse)
def get_conversation_messages(
        conversation_id: str,
        user_id: str = Query(...),
        db: Session = Depends(get_db),
):
    """Get message history for a conversation."""
    log.info(f"[TRAVEL_ROUTES] Getting history for: {conversation_id}")

    # Verify conversation exists
    try:
        get_conversation(conversation_id, user_id, db)
    except ValueError:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Fetch messages using custom SQLAlchemy adapter
    messages_raw = get_session_history_messages(conversation_id, db)

    # Convert LangChain BaseMessages to Pydantic schema
    formatted_messages = [
        Message(role="user" if msg.type == "human" else "assistant", content=msg.content)
        for msg in messages_raw
    ]

    return HistoryResponse(
        conversation_id=conversation_id,
        messages=formatted_messages,
        count=len(formatted_messages)
    )


@router.delete("/conversations/{conversation_id}")
def remove_conversation(
        conversation_id: str,
        user_id: str = Query(...),
        db: Session = Depends(get_db),
):
    """Delete a conversation for a user."""
    try:
        conv = get_conversation(conversation_id, user_id, db)
    except ValueError:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Actually delete
    db.delete(conv)
    db.commit()

    return {"detail": f"Conversation {conversation_id} deleted"}
