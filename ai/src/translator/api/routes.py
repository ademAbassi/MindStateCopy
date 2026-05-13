# ai/src/translator/api/routes.py
import os
from urllib.parse import quote as _quote

from fastapi import APIRouter, Depends, Form, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session
from typing import List

from ai.src.data.db import get_db
from ai.src.utils.logger import log
from ..api.schemas import (
    TranslateIn,
    GlossaryEntryIn,
    GlossaryEntryUpdate,
    GlossaryEntryOut,
    HistoryItemOut,
    HistoryDetailOut,
)
from ..db.models import TranslationGlossary, TranslationHistory
from ..services.translator_service import translate_text, translate_text_async
from ..services.text_extractor import extract_text_from_upload
from ..services.docx_translator import translate_docx_bytes
from ..services.glossary_service import (
    build_glossary_clause,
    fetch_relevant_entries,
)
from ..services.history_service import log_translation


router = APIRouter(prefix="/translate", tags=["Translator"])


# ── Translation endpoints ────────────────────────────────────────────

@router.post("")
async def translate(payload: TranslateIn, db: Session = Depends(get_db)):
    log.info(
        "[Translator] POST /translate user=%s ws=%s %s->%s text_len=%d",
        payload.user_id, payload.workspace_id,
        payload.source_lang or "auto", payload.target_lang, len(payload.text or ""),
    )
    entries = fetch_relevant_entries(
        db,
        workspace_id=payload.workspace_id,
        target_lang=payload.target_lang,
        source_text=payload.text,
    )
    glossary_clause = build_glossary_clause(entries)
    translated, chunks = await translate_text_async(
        text=payload.text,
        target_lang=payload.target_lang,
        source_lang=payload.source_lang,
        glossary_clause=glossary_clause,
    )
    log_translation(
        db,
        user_id=payload.user_id,
        workspace_id=payload.workspace_id,
        source_lang=payload.source_lang,
        target_lang=payload.target_lang,
        source_text=payload.text,
        target_text=translated,
        chunk_count=chunks,
        glossary_applied=len(entries),
    )
    return {
        "translated": translated,
        "glossary_applied": len(entries),
        "chunks": chunks,
    }


@router.post("/file")
async def translate_file(
    files: List[UploadFile] = File(...),
    target_lang: str = Form(...),
    source_lang: str | None = Form(None),
    workspace_id: str | None = Form(None),
    user_id: str | None = Form(None),
    db: Session = Depends(get_db),
):
    log.info(
        "[Translator] POST /translate/file user=%s ws=%s %s->%s files=%d",
        user_id, workspace_id, source_lang or "auto", target_lang, len(files or []),
    )
    if not files:
        raise HTTPException(status_code=400, detail="No files uploaded")

    combined_text_parts: list[str] = []
    file_names: list[str] = []
    for f in files:
        text = await extract_text_from_upload(f)
        if not text.strip():
            continue
        header = f"\n\n### {f.filename}\n\n"
        combined_text_parts.append(header + text)
        file_names.append(f.filename or "file")

    if not combined_text_parts:
        raise HTTPException(
            status_code=400,
            detail="Could not extract text from uploaded files",
        )

    combined_text = "\n\n".join(combined_text_parts)
    entries = fetch_relevant_entries(
        db,
        workspace_id=workspace_id,
        target_lang=target_lang,
        source_text=combined_text,
    )
    glossary_clause = build_glossary_clause(entries)
    translated, chunks = await translate_text_async(
        text=combined_text,
        target_lang=target_lang,
        source_lang=source_lang,
        glossary_clause=glossary_clause,
    )
    log_translation(
        db,
        user_id=user_id,
        workspace_id=workspace_id,
        source_lang=source_lang,
        target_lang=target_lang,
        source_text=combined_text,
        target_text=translated,
        chunk_count=chunks,
        glossary_applied=len(entries),
        file_name=", ".join(file_names) if file_names else None,
        file_kind="multi" if len(file_names) > 1 else _file_kind(file_names[0] if file_names else None),
    )
    return {
        "translated": translated,
        "glossary_applied": len(entries),
        "chunks": chunks,
    }


def _file_kind(name: str | None) -> str | None:
    if not name:
        return None
    ext = (os.path.splitext(name)[1] or "").lower().lstrip(".")
    return ext or None


# ── DOCX in / DOCX out ───────────────────────────────────────────────

@router.post("/file/docx")
async def translate_file_docx(
    file: UploadFile = File(...),
    target_lang: str = Form(...),
    source_lang: str | None = Form(None),
    workspace_id: str | None = Form(None),
    user_id: str | None = Form(None),
    db: Session = Depends(get_db),
):
    """
    Translate a single .docx file and return a .docx with the same
    structure (styles, headings, lists, tables) — paragraph-by-paragraph.
    """
    log.info(
        "[Translator] POST /translate/file/docx user=%s ws=%s %s->%s file=%s",
        user_id, workspace_id, source_lang or "auto", target_lang, file.filename,
    )
    ext = (os.path.splitext(file.filename or "")[1] or "").lower()
    if ext != ".docx":
        raise HTTPException(status_code=400, detail="Only .docx files are supported on this endpoint")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file")

    # Quick text extraction from the DOCX bytes for glossary scoping.
    # Done in-memory; the actual translation re-parses to preserve structure.
    try:
        from docx import Document as _Document
        from io import BytesIO as _BytesIO
        _doc = _Document(_BytesIO(content))
        sample_text = "\n".join(p.text for p in _doc.paragraphs if p.text)
    except Exception:
        sample_text = ""

    entries = fetch_relevant_entries(
        db,
        workspace_id=workspace_id,
        target_lang=target_lang,
        source_text=sample_text,
    )
    glossary_clause = build_glossary_clause(entries)

    translated_bytes = await translate_docx_bytes(
        content=content,
        target_lang=target_lang,
        source_lang=source_lang,
        glossary_clause=glossary_clause,
    )

    log_translation(
        db,
        user_id=user_id,
        workspace_id=workspace_id,
        source_lang=source_lang,
        target_lang=target_lang,
        source_text=sample_text,
        target_text="",  # we don't store the translated DOCX body here
        chunk_count=1,
        glossary_applied=len(entries),
        file_name=file.filename,
        file_kind="docx",
    )

    base = os.path.splitext(file.filename or "translation")[0]
    out_name = f"{base}.{target_lang}.docx"
    ascii_fallback = out_name.encode("ascii", "replace").decode("ascii").replace("?", "_")
    encoded = _quote(out_name, safe="")

    return Response(
        content=translated_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_fallback}"; '
                f"filename*=UTF-8''{encoded}"
            ),
            "Content-Length": str(len(translated_bytes)),
            "X-Glossary-Applied": str(len(entries)),
        },
    )


# ── Translation history ──────────────────────────────────────────────

@router.get("/history", response_model=list[HistoryItemOut])
def list_history(
    user_id: str = Query(...),
    workspace_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List the caller's recent translations, newest first."""
    q = db.query(TranslationHistory).filter(TranslationHistory.user_id == user_id)
    if workspace_id:
        q = q.filter(TranslationHistory.workspace_id == workspace_id)
    rows = (
        q.order_by(TranslationHistory.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    log.info(
        "[Translator] GET /translate/history user=%s ws=%s -> %d rows",
        user_id, workspace_id, len(rows),
    )
    return [
        HistoryItemOut(
            id=r.id,
            user_id=r.user_id,
            workspace_id=r.workspace_id,
            source_lang=r.source_lang,
            target_lang=r.target_lang,
            source_chars=r.source_chars,
            target_chars=r.target_chars,
            chunk_count=r.chunk_count,
            glossary_applied=r.glossary_applied,
            file_name=r.file_name,
            file_kind=r.file_kind,
            source_preview=r.source_preview,
            target_preview=r.target_preview,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/history/{item_id}", response_model=HistoryDetailOut)
def get_history_detail(
    item_id: int,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    row = db.get(TranslationHistory, item_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    if row.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    return HistoryDetailOut(
        id=row.id,
        user_id=row.user_id,
        workspace_id=row.workspace_id,
        source_lang=row.source_lang,
        target_lang=row.target_lang,
        source_chars=row.source_chars,
        target_chars=row.target_chars,
        chunk_count=row.chunk_count,
        glossary_applied=row.glossary_applied,
        file_name=row.file_name,
        file_kind=row.file_kind,
        source_preview=row.source_preview,
        target_preview=row.target_preview,
        created_at=row.created_at,
        source_text=row.source_text,
        target_text=row.target_text,
    )


@router.delete("/history/{item_id}", status_code=204)
def delete_history_item(
    item_id: int,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    row = db.get(TranslationHistory, item_id)
    if not row:
        return
    if row.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    db.delete(row)
    db.commit()


@router.delete("/history", status_code=204)
def clear_history(
    user_id: str = Query(...),
    workspace_id: str | None = Query(None),
    db: Session = Depends(get_db),
):
    """Clear all history for the user (optionally scoped to a workspace)."""
    q = db.query(TranslationHistory).filter(TranslationHistory.user_id == user_id)
    if workspace_id:
        q = q.filter(TranslationHistory.workspace_id == workspace_id)
    q.delete(synchronize_session=False)
    db.commit()


# ── Glossary CRUD ────────────────────────────────────────────────────

def _row_to_out(row: TranslationGlossary) -> GlossaryEntryOut:
    return GlossaryEntryOut(
        id=row.id,
        workspace_id=row.workspace_id,
        user_id=row.user_id,
        source_term=row.source_term,
        target_term=row.target_term,
        target_lang=row.target_lang,
        case_sensitive=row.case_sensitive,
        notes=row.notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get("/glossary", response_model=list[GlossaryEntryOut])
def list_glossary(
    user_id: str = Query(...),
    workspace_id: str | None = Query(None),
    target_lang: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    """List glossary entries for the user's workspace (or global = no workspace_id)."""
    q = db.query(TranslationGlossary)
    if workspace_id:
        q = q.filter(TranslationGlossary.workspace_id == workspace_id)
    else:
        q = q.filter(TranslationGlossary.workspace_id.is_(None))
    if target_lang:
        q = q.filter(TranslationGlossary.target_lang.in_([target_lang, "*"]))
    if search:
        like = f"%{search.lower()}%"
        from sqlalchemy import or_, func
        q = q.filter(or_(
            func.lower(TranslationGlossary.source_term).like(like),
            func.lower(TranslationGlossary.target_term).like(like),
        ))
    rows = q.order_by(TranslationGlossary.source_term.asc()).all()
    return [_row_to_out(r) for r in rows]


@router.post("/glossary", response_model=GlossaryEntryOut, status_code=201)
def create_glossary_entry(payload: GlossaryEntryIn, db: Session = Depends(get_db)):
    row = TranslationGlossary(
        workspace_id=payload.workspace_id,
        user_id=payload.user_id,
        source_term=payload.source_term.strip(),
        target_term=payload.target_term.strip(),
        target_lang=(payload.target_lang or "*").strip().lower(),
        case_sensitive=payload.case_sensitive,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row_to_out(row)


@router.put("/glossary/{entry_id}", response_model=GlossaryEntryOut)
def update_glossary_entry(
    entry_id: int,
    payload: GlossaryEntryUpdate,
    db: Session = Depends(get_db),
):
    row = db.get(TranslationGlossary, entry_id)
    if not row:
        raise HTTPException(status_code=404, detail="Glossary entry not found")
    if row.user_id != payload.user_id:
        # Only the creator can edit; admins not yet supported here.
        raise HTTPException(status_code=403, detail="Unauthorized")

    if payload.source_term is not None:
        row.source_term = payload.source_term.strip()
    if payload.target_term is not None:
        row.target_term = payload.target_term.strip()
    if payload.target_lang is not None:
        row.target_lang = payload.target_lang.strip().lower() or "*"
    if payload.case_sensitive is not None:
        row.case_sensitive = payload.case_sensitive
    if payload.notes is not None:
        row.notes = payload.notes

    db.commit()
    db.refresh(row)
    return _row_to_out(row)


@router.delete("/glossary/{entry_id}", status_code=204)
def delete_glossary_entry(
    entry_id: int,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    row = db.get(TranslationGlossary, entry_id)
    if not row:
        return
    if row.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    db.delete(row)
    db.commit()
