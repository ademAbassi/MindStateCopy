# ai/src/agents/qa_automation/v1/db/models.py
from sqlalchemy import Column, Integer, Text
from ai.src.data.base import Base

class QAChatHistory(Base):
    """
    Model for qa_automation v1 conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "qa_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # For easy filtering by session
    message = Column(Text)  # JSON string containing LangChain message format
