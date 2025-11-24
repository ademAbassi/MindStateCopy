from sqlalchemy import Column, Integer, String, Text
from sqlalchemy.orm import relationship
from ai.src.data.models import Base
import sqlalchemy as sa

class DocumentParsed(Base):
    __tablename__ = "documents_parsed"

    id = Column(String, primary_key=True)
    session_id = Column(String, unique=True, index=True)
    markdown_document = Column(Text)

    history = relationship("History", back_populates="document", 
                           primaryjoin="DocumentParsed.session_id==History.session_id")


class History(Base):
    __tablename__ = "history"

    id = Column(Integer, primary_key=True)
    session_id = Column(String, unique=True, index=True)
    message = Column(Text)  # JSON string

    document = relationship("DocumentParsed", 
                            back_populates="history",
                            primaryjoin="History.session_id==DocumentParsed.session_id")

