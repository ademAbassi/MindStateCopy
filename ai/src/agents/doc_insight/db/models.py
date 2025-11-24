from sqlalchemy import Column, Integer, String
from ai.src.data.models import Base

class History(Base):
    __tablename__ = "history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, index=True)
    message = Column(String)   
