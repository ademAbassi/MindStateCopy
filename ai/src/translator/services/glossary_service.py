# ai/src/translator/services/glossary_service.py
"""
Glossary helpers used by the Translator API.

The glossary is workspace-scoped. When a translation request is made with a
workspace_id, we fetch the entries matching the target language (or `*` for
"any target") and build a small section appended to the LLM system prompt
that instructs the model to apply the substitutions consistently.

We do NOT do mechanical search-replace: many languages inflect words around
the substitution (gender/number agreement, declensions), and a blunt
replace would break the surrounding grammar.
"""
from __future__ import annotations
import re
from typing import Iterable

from sqlalchemy.orm import Session

from ai.src.translator.db.models import TranslationGlossary


def _entry_relevant(entry: TranslationGlossary, source_text: str) -> bool:
    """Skip entries whose source_term doesn't even appear in the text."""
    if not entry.source_term:
        return False
    if entry.case_sensitive:
        return entry.source_term in source_text
    return entry.source_term.lower() in source_text.lower()


def fetch_relevant_entries(
    db: Session,
    workspace_id: str | None,
    target_lang: str,
    source_text: str,
    *,
    max_entries: int = 80,
) -> list[TranslationGlossary]:
    """Return the workspace glossary entries that:
      - match the requested target_lang (or are marked '*' / any),
      - actually appear in the source text.

    Capped at *max_entries* to keep the prompt manageable.
    """
    if not workspace_id:
        return []
    q = (
        db.query(TranslationGlossary)
        .filter(TranslationGlossary.workspace_id == workspace_id)
        .filter(TranslationGlossary.target_lang.in_([target_lang, "*"]))
    )
    candidates = q.all()
    return [e for e in candidates if _entry_relevant(e, source_text)][:max_entries]


def build_glossary_clause(entries: Iterable[TranslationGlossary]) -> str:
    """Render the relevant entries as a clear, model-friendly block.

    Returns "" if no entries — callers can concatenate unconditionally.
    """
    items = list(entries)
    if not items:
        return ""

    lines: list[str] = [
        "",
        "CORPORATE TERMINOLOGY (MUST be respected):",
        "Apply these term substitutions consistently. They are non-negotiable.",
        "Inflect them naturally for the surrounding grammar when needed.",
        "",
    ]
    for e in items:
        cs_hint = " (case-sensitive)" if e.case_sensitive else ""
        if e.target_term == e.source_term or e.target_term.strip() == "":
            # Keep-as-is rule
            lines.append(f'- KEEP "{e.source_term}" UNCHANGED{cs_hint}')
        else:
            lines.append(f'- "{e.source_term}" -> "{e.target_term}"{cs_hint}')
    return "\n".join(lines) + "\n"
