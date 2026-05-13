# ai/src/translator/services/history_service.py
"""Lightweight logger for the Translator. Persists one row per request
so the user can list past translations and the DPO can audit usage."""
from __future__ import annotations

from sqlalchemy.orm import Session

from ai.src.translator.db.models import TranslationHistory
from ai.src.utils.logger import log


_PREVIEW_CHARS = 240
# Cap on full text stored in history. 500k chars ~= 150 pages — enough for
# any reasonable corporate doc, while keeping rows small enough to scan and
# avoiding accidental storage of monster files.
_MAX_FULL_TEXT_CHARS = 500_000


def _preview(text: str | None) -> str | None:
    if not text:
        return None
    t = text.strip()
    if len(t) <= _PREVIEW_CHARS:
        return t
    return t[:_PREVIEW_CHARS] + "..."


def _bounded(text: str | None) -> str | None:
    if not text:
        return None
    if len(text) <= _MAX_FULL_TEXT_CHARS:
        return text
    return text[:_MAX_FULL_TEXT_CHARS] + "\n\n[... tronqué — trop volumineux pour stockage historique ...]"


def log_translation(
    db: Session,
    *,
    user_id: str | None,
    workspace_id: str | None,
    source_lang: str | None,
    target_lang: str,
    source_text: str,
    target_text: str,
    chunk_count: int = 1,
    glossary_applied: int = 0,
    file_name: str | None = None,
    file_kind: str | None = None,
) -> int | None:
    """Persist one history row. Returns the row id, or None if user_id is
    missing (anonymous requests are not logged)."""
    if not user_id:
        log.info("[Translator] log_translation skipped: no user_id (anonymous request)")
        return None
    try:
        row = TranslationHistory(
            user_id=user_id,
            workspace_id=workspace_id,
            source_lang=source_lang or "auto",
            target_lang=target_lang,
            source_chars=len(source_text or ""),
            target_chars=len(target_text or ""),
            chunk_count=chunk_count,
            glossary_applied=glossary_applied,
            file_name=file_name,
            file_kind=file_kind,
            source_preview=_preview(source_text),
            target_preview=_preview(target_text),
            source_text=_bounded(source_text),
            target_text=_bounded(target_text),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        log.info(
            "[Translator] logged history id=%s user=%s %s->%s (%d->%d car, %d chunks, file=%s)",
            row.id, user_id, source_lang or "auto", target_lang,
            len(source_text or ""), len(target_text or ""), chunk_count, file_name,
        )
        return row.id
    except Exception as e:
        # History logging must never break the actual translation response.
        log.warning("[Translator] log_translation failed: %s", e, exc_info=True)
        db.rollback()
        return None
