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


class TranslationHistory(Base, TimestampMixin):
    """
    Audit + retrieval log for every translation request.

    Stores enough to:
    - rebuild the result page (preview of source & target)
    - feed a /translations history view per user/workspace
    - feed an admin audit export for the DPO
    """
    __tablename__ = "translation_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    workspace_id = Column(String, nullable=True, index=True)
    client_id = Column(String, nullable=True, index=True)

    source_lang = Column(String, nullable=True)        # "auto" if not specified
    target_lang = Column(String, nullable=False, index=True)
    source_chars = Column(Integer, nullable=False, default=0)
    target_chars = Column(Integer, nullable=False, default=0)
    chunk_count = Column(Integer, nullable=False, default=1)
    glossary_applied = Column(Integer, nullable=False, default=0)

    # File mode (null for plain-text translations)
    file_name = Column(String, nullable=True)
    file_kind = Column(String, nullable=True)          # "docx" | "pdf" | "xlsx" | "txt" | ...

    # Compact previews for the history list view (~240 chars each)
    source_preview = Column(Text, nullable=True)
    target_preview = Column(Text, nullable=True)

    # Full source and translated text, lazily fetched via the detail endpoint.
    # Capped at MAX_HISTORY_TEXT_CHARS in history_service to keep rows reasonable.
    source_text = Column(Text, nullable=True)
    target_text = Column(Text, nullable=True)
