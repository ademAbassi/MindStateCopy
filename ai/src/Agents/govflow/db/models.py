# from sqlalchemy import Column, ForeignKey, Integer, String, Text, DateTime, JSON
# from sqlalchemy.orm import declarative_base
# from datetime import datetime, timezone

# Base = declarative_base()



# class Document(Base):
#     __tablename__ = "documents"
#     id = Column(Integer, primary_key=True)
#     file_path = Column(String, nullable=False)
#     raw_text = Column(Text, nullable=False)
#     status = Column(String, default="pending")
#     created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

# class DocumentAnalysis(Base):
#     __tablename__ = "document_analysis"
#     id = Column(Integer, primary_key=True)
#     document_id = Column(Integer, ForeignKey("documents.id"))
#     type_document = Column(String)
#     auteur = Column(String)
#     date = Column(String)
#     informations_cles = Column(Text)
#     resume = Column(Text)
#     service_concerne = Column(String)
#     created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

# src/agents/govflow/db/models.py
from sqlalchemy import Column, ForeignKey, Integer, String, Text, DateTime
from sqlalchemy.orm import declarative_base
from datetime import datetime, timezone

Base = declarative_base()

class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True)
    file_path = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    status = Column(String, default="pending")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

class DocumentAnalysis(Base):
    __tablename__ = "document_analysis"
    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    type_document = Column(String)
    auteur = Column(String)
    date = Column(String)
    informations_cles = Column(Text)
    resume = Column(Text)
    service_concerne = Column(String)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

