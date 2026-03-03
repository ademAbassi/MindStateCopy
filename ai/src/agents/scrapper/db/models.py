# ai/src/agents/scrapper/db/models.py
from datetime import datetime, timezone
from sqlalchemy import (
    Column, Integer, String, Text, Float, Date,
    DateTime, ForeignKey, Boolean, JSON
)
from sqlalchemy.orm import relationship
from ai.src.data.base import Base


class RawTender(Base):
    """Raw scraped tender data from TUNEPS portal."""
    __tablename__ = "raw_tenders"

    id = Column(Integer, primary_key=True)
    tender_number = Column(String, unique=True, nullable=False, index=True)  # N° A.O — dedup key
    raw_json = Column(JSON, nullable=True)         # Extracted listing data
    detail_json = Column(JSON, nullable=True)      # Extracted detail page data
    raw_html = Column(Text, nullable=True)          # Listing row HTML (debug)
    detail_html = Column(Text, nullable=True)       # Detail page HTML (debug)
    source_url = Column(String, nullable=True)
    scraped_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    is_normalized = Column(Boolean, default=False)

    normalized = relationship(
        "NormalizedTender", back_populates="raw_tender",
        uselist=False, cascade="all, delete-orphan"
    )


class NormalizedTender(Base):
    """LLM-normalized tender data with structured columns."""
    __tablename__ = "normalized_tenders"

    id = Column(Integer, primary_key=True)
    raw_tender_id = Column(Integer, ForeignKey("raw_tenders.id"), nullable=False, unique=True)
    tender_number = Column(String, unique=True, nullable=False, index=True)

    # Listing fields (cleaned)
    buyer = Column(String, nullable=True)            # Acheteur public
    publication_date = Column(Date, nullable=True)    # Date Publication (parsed)
    subject = Column(Text, nullable=True)             # Objet A.O
    submission_deadline = Column(DateTime(timezone=True), nullable=True)  # Dernier Délai

    # LLM-extracted fields
    category = Column(String, nullable=True)          # "Fournitures" / "Travaux" / "Services"
    sector = Column(String, nullable=True)            # "Énergie" / "BTP" / "IT" etc.
    region = Column(String, nullable=True)            # Extracted from buyer name
    estimated_budget = Column(Float, nullable=True)   # If available in detail page
    keywords = Column(JSON, nullable=True)            # LLM-extracted keywords list
    summary_fr = Column(Text, nullable=True)          # LLM-generated French summary
    summary_ar = Column(Text, nullable=True)          # LLM-generated Arabic summary
    language = Column(String, nullable=True)           # "fr" / "ar"
    detail_fields = Column(JSON, nullable=True)       # All extra detail page fields

    # Meta
    normalized_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    llm_model = Column(String, nullable=True)

    raw_tender = relationship("RawTender", back_populates="normalized")
