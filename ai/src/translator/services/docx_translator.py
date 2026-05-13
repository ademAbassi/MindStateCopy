# ai/src/translator/services/docx_translator.py
"""
Translate a .docx file paragraph-by-paragraph and return a new .docx with
the same structure (styles, alignment, headings, list markers, tables).

Trade-off for v1: we translate each paragraph as one string and write the
result back into the FIRST run of that paragraph, clearing the others.
This preserves paragraph-level styling (heading, alignment, list level)
but loses intra-paragraph formatting (mid-sentence bold/italic spans).
Acceptable for v1 — the alternative is run-by-run translation which
fragments context and degrades quality far more than losing a bold word.

Concurrency: translations are dispatched via asyncio.to_thread so multiple
paragraphs travel through the LLM in parallel. Capped to avoid swamping
the provider.
"""
from __future__ import annotations

import asyncio
from io import BytesIO
from typing import Iterable

from docx import Document
from docx.text.paragraph import Paragraph

from .translator_service import translate_text


# Hard cap on concurrent translation calls to the upstream provider.
_TRANSLATION_CONCURRENCY = 6


def _iter_all_paragraphs(doc) -> Iterable[Paragraph]:
    """Yield body paragraphs first, then table-cell paragraphs (depth-first)."""
    for p in doc.paragraphs:
        yield p
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    yield p


def _replace_paragraph_text(paragraph: Paragraph, new_text: str) -> None:
    """Put *new_text* into the paragraph while preserving its style.

    Strategy: keep the first run (which carries the dominant style), set
    its text to *new_text*, blank all other runs. If the paragraph has no
    runs (e.g. empty heading), add one.
    """
    runs = paragraph.runs
    if not runs:
        paragraph.add_run(new_text)
        return
    runs[0].text = new_text
    for r in runs[1:]:
        r.text = ""


async def translate_docx_bytes(
    content: bytes,
    target_lang: str,
    source_lang: str | None = None,
    glossary_clause: str = "",
) -> bytes:
    """Translate a DOCX and return the resulting DOCX bytes."""
    doc = Document(BytesIO(content))

    paragraphs = list(_iter_all_paragraphs(doc))
    # Map of paragraph index -> original text we need to translate
    pending: list[tuple[int, str]] = []
    for i, p in enumerate(paragraphs):
        text = (p.text or "").strip()
        if text:
            pending.append((i, text))

    if not pending:
        # Nothing to translate — return the original
        buf = BytesIO()
        doc.save(buf)
        return buf.getvalue()

    semaphore = asyncio.Semaphore(_TRANSLATION_CONCURRENCY)

    async def _one(i: int, text: str) -> tuple[int, str]:
        async with semaphore:
            translated = await asyncio.to_thread(
                translate_text, text, target_lang, source_lang, glossary_clause,
            )
            return i, translated

    results = await asyncio.gather(*(_one(i, t) for i, t in pending))

    for i, translated in results:
        _replace_paragraph_text(paragraphs[i], translated)

    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()
