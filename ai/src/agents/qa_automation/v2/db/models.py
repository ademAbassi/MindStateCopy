# ai/src/agents/qa_automation/v2/db/models.py
from sqlalchemy import Column, Integer, Text
from ai.src.data.base import Base

class QAChatHistoryV2(Base):
    """
    Model for qa_automation_v2 conversation history table.
    
    This table is for the MCP-based V2 agent.
    """
    __tablename__ = "qa_chat_v2"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)
    message = Column(Text)  # JSON string containing LangChain message format
