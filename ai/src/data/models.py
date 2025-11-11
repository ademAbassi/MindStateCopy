from typing import Optional

from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.ext.declarative import declarative_base
from datetime import datetime
from pydantic import BaseModel, EmailStr


class User(BaseModel):
    id: str
    first_name: str
    last_name: str
    email: EmailStr
    phone: Optional[str] = None
    prompt: Optional[str] = None
    selected_agent: Optional[str] = None
    status: Optional[str] = "offline"
    last_connection: Optional[datetime] = None

class MessageRequest(BaseModel):
    user_id: str
    user_message: str


Base = declarative_base()

class OpenAIUsage(Base):
    __tablename__ = "openai_usage"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, index=True)
    model = Column(String)
    usage_type = Column(String)  # "chat" or "embedding"
    input_tokens = Column(Integer)
    output_tokens = Column(Integer)
    cost_usd = Column(Float)
    timestamp = Column(DateTime, default=datetime.utcnow)
