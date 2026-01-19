# ai/src/data/deps.py

from fastapi import Depends
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.travel_agent.db.langchain_history import (
    SQLAlchemyChatHistory,
)


def get_chat_history(
    session_id: str,
    db: Session = Depends(get_db),
):
    return SQLAlchemyChatHistory(
        session_id=session_id,
        db=db,
    )
