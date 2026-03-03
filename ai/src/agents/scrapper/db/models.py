# ai/src/agents/scrapper/db/models.py
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, Integer, String, Text, Float, Date,
    DateTime, ForeignKey, Boolean, JSON, UniqueConstraint,
)
from sqlalchemy.orm import relationship
from ai.src.data.base import Base


class RawTender(Base):
    """Raw scraped tender data from TUNEPS portal."""
    __tablename__ = "raw_tenders"

    id = Column(Integer, primary_key=True)
    tender_number = Column(String, unique=True, nullable=False, index=True)
    raw_json = Column(JSON, nullable=True)
    detail_json = Column(JSON, nullable=True)
    raw_html = Column(Text, nullable=True)
    detail_html = Column(Text, nullable=True)
    source_url = Column(String, nullable=True)
    scraped_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    is_normalized = Column(Boolean, default=False)

    normalized = relationship(
        "NormalizedTender",
        back_populates="raw_tender",
        uselist=False,
        cascade="all, delete-orphan",
    )


class NormalizedTender(Base):
    """LLM-normalized tender data with structured columns."""
    __tablename__ = "normalized_tenders"

    id = Column(Integer, primary_key=True)
    raw_tender_id = Column(
        Integer,
        ForeignKey("raw_tenders.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    tender_number = Column(String, unique=True, nullable=False, index=True)

    # --- Core fields from listing ---
    buyer = Column(String, nullable=True)
    publication_date = Column(Date, nullable=True)
    subject = Column(Text, nullable=True)
    submission_deadline = Column(DateTime(timezone=True), nullable=True)

    # --- LLM-enriched fields ---
    category = Column(String, nullable=True)       # "Fournitures" / "Travaux" / "Services"
    sector = Column(String, nullable=True)          # "Énergie" / "BTP" / "IT" etc.
    region = Column(String, nullable=True)          # Extracted from buyer name
    estimated_budget = Column(Float, nullable=True)
    keywords = Column(JSON, nullable=True)          # List of keywords
    summary_fr = Column(Text, nullable=True)        # French summary
    summary_ar = Column(Text, nullable=True)        # Arabic summary (if applicable)
    language = Column(String, nullable=True)         # "fr" / "ar"

    # --- All extra detail page fields ---
    detail_fields = Column(JSON, nullable=True)

    # --- Meta ---
    normalized_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    llm_model = Column(String, nullable=True)

    raw_tender = relationship("RawTender", back_populates="normalized")
