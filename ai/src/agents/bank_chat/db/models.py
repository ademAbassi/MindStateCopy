# ai/src/agents/bank_chat/db/models.py
from sqlalchemy import Column, Integer, String
from ai.src.data.models import Base


class BankChatHistory(Base):
    """
    Model for bank_chat conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "bank_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, index=True)  # For easy filtering by session
    message = Column(String)  # JSON string containing LangChain message format
