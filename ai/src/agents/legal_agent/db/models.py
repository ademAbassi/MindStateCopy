# ai/src/agents/legal_agent/db/models.py
from sqlalchemy import Column, Integer, Text
from  ai.src.data.base import Base

class LegalAgentHistory(Base):
    """
    Model for legal_agent conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "legal_agent"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # For easy filtering by session
    message = Column(Text)  # JSON string containing LangChain message format
