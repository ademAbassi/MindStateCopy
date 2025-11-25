from sqlalchemy import Column, Integer, String, Text
from sqlalchemy.orm import relationship
from ai.src.data.models import Base
import sqlalchemy as sa

class DocumentParsed(Base):
    __tablename__ = "documents_parsed"

    id = Column(String, primary_key=True, index=True)  # doc_id
    session_id = Column(String, unique=True, index=True)  # one session = one doc
    markdown_document = Column(Text)

    # One-to-many: one document has many history messages
    history = relationship("History", back_populates="document", cascade="all, delete-orphan")

class History(Base):
    __tablename__ = "history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, index=True)  # for easy filtering
    message = Column(String)  # JSON string of LC messages

    document_id = Column(String, sa.ForeignKey("documents_parsed.id"))
    document = relationship("DocumentParsed", back_populates="history")
