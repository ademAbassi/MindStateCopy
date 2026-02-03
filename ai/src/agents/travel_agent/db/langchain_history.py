# ai/src/agents/travel_agent/db/langchain_history.py

from typing import List

from langchain_core.chat_history import BaseChatMessageHistory
from langchain_core.messages import (
    BaseMessage,
    HumanMessage,
    AIMessage,
    SystemMessage,
)

from sqlalchemy.orm import Session
from sqlalchemy import select, delete

from .models import TravelChatHistory


# ---------------------------
# Serialization helpers
# ---------------------------
def serialize_message(message: BaseMessage) -> dict:
    return {
        "type": message.type,
        "content": message.content,
        "additional_kwargs": message.additional_kwargs,
    }


def deserialize_message(data: dict) -> BaseMessage:
    msg_type = data["type"]

    if msg_type == "human":
        return HumanMessage(**data)
    if msg_type == "ai":
        return AIMessage(**data)
    if msg_type == "system":
        return SystemMessage(**data)

    raise ValueError(f"Unsupported message type: {msg_type}")


# ---------------------------
# LangChain adapter (SYNC)
# ---------------------------
class SQLAlchemyChatHistory(BaseChatMessageHistory):
    def __init__(
        self,
        session_id: str,
        db: Session,
    ):
        self.session_id = session_id
        self.db = db

    @property
    def messages(self) -> List[BaseMessage]:
        result = self.db.execute(
            select(TravelChatHistory)
            .where(TravelChatHistory.session_id == self.session_id)
            .order_by(TravelChatHistory.id)
        )
        rows = result.scalars().all()
        return [deserialize_message(row.message) for row in rows]

    def add_message(self, message: BaseMessage) -> None:
        record = TravelChatHistory(
            session_id=self.session_id,
            message=serialize_message(message),
        )
        self.db.add(record)
        self.db.commit()

    def clear(self) -> None:
        self.db.execute(
            delete(TravelChatHistory)
            .where(TravelChatHistory.session_id == self.session_id)
        )
        self.db.commit()
