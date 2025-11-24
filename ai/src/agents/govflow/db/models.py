
# src/agents/govflow/db/models.py

from sqlalchemy import Column, ForeignKey, Integer, String, Text, DateTime, func, Index

from ai.src.data.models import Base
from datetime import datetime, timezone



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


# class GovFlowChatHistory(Base):
#     __tablename__ = "govflow_chat_history"

#     id = Column(Integer, primary_key=True, autoincrement=True)
#     session_id = Column(String(255), nullable=False, index=True)
#     type = Column(String(50), nullable=False)        # "human" ou "ai"
#     message = Column(Text, nullable=False)           # JSON stringifié du message LangChain
#     created_at = Column(
#         DateTime(timezone=True),
#         server_default=func.now(),
#         nullable=False,
#     )

#     # Index composé pour des requêtes rapides par session + date
#     __table_args__ = (
#         Index("ix_govflow_chat_history_session_created", "session_id", "created_at"),
#     )

#     def to_langchain_message(self):
#         """Utilitaire pour reconvertir en objet LangChain si besoin"""
#         import json
#         from langchain_core.messages import HumanMessage, AIMessage
#         content = json.loads(self.message)
#         if self.type == "human":
#             return HumanMessage(content=content["data"]["content"])
#         elif self.type == "ai":
#             return AIMessage(content=content["data"]["content"])
#         return None

#     def __repr__(self):
#         return f"<GovFlowChatHistory session={self.session_id} type={self.type} at={self.created_at}>"

