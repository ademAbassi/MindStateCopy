# ai/src/translator/db/models.py
from datetime import datetime

from sqlalchemy import Column, DateTime, String, Integer, Text, Boolean, ForeignKey

from ai.src.data.base import Base


class TimestampMixin:
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TranslationGlossary(Base, TimestampMixin):
    """
    Workspace-scoped termbase used by the Translator.

    Each row binds a source term to a target term for a specific target
    language. The Translator injects the relevant subset (matching the
    requested target_lang) into the LLM system prompt so the model
    consistently applies the corporate terminology.

    Notes:
    - `source_term` is matched against the input text (case-insensitive
      unless `case_sensitive` is true). The model is INSTRUCTED to apply
      the substitution; we don't do mechanical search-replace because that
      breaks inflections in many languages.
    - `target_lang` is a free-form ISO-ish string ("fr", "en", "de", "ar"…)
      — same shape as the rest of the translator API. Use "*" to match any
      target (useful for brand names that should never be translated).
    """
    __tablename__ = "translation_glossary"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=True, index=True)
    user_id = Column(String, nullable=False, index=True)  # creator
    client_id = Column(String, nullable=True, index=True)

    source_term = Column(String, nullable=False, index=True)
    target_term = Column(String, nullable=False)
    target_lang = Column(String, nullable=False, index=True, default="*")  # "*" = any
    case_sensitive = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
