# ai/src/translator/api/schemas.py
from datetime import datetime

from pydantic import BaseModel, Field


class TranslateIn(BaseModel):
    text: str
    target_lang: str
    source_lang: str | None = None
    workspace_id: str | None = None  # if set, apply the workspace glossary
    user_id: str | None = None       # for audit / scoping


class GlossaryEntryIn(BaseModel):
    user_id: str
    workspace_id: str | None = None
    source_term: str = Field(min_length=1, max_length=256)
    target_term: str = Field(min_length=1, max_length=512)
    target_lang: str = Field(default="*", max_length=16)
    case_sensitive: bool = False
    notes: str | None = None


class GlossaryEntryUpdate(BaseModel):
    user_id: str
    source_term: str | None = Field(default=None, min_length=1, max_length=256)
    target_term: str | None = Field(default=None, min_length=1, max_length=512)
    target_lang: str | None = Field(default=None, max_length=16)
    case_sensitive: bool | None = None
    notes: str | None = None


class GlossaryEntryOut(BaseModel):
    id: int
    workspace_id: str | None
    user_id: str
    source_term: str
    target_term: str
    target_lang: str
    case_sensitive: bool
    notes: str | None
    created_at: datetime | None
    updated_at: datetime | None


class HistoryItemOut(BaseModel):
    id: int
    user_id: str
    workspace_id: str | None
    source_lang: str | None
    target_lang: str
    source_chars: int
    target_chars: int
    chunk_count: int
    glossary_applied: int
    file_name: str | None
    file_kind: str | None
    source_preview: str | None
    target_preview: str | None
    created_at: datetime | None


class HistoryDetailOut(HistoryItemOut):
    source_text: str | None
    target_text: str | None
