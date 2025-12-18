# ai/src/translator/api/routes.py
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import List

from ..api.schemas import TranslateIn
from ..services.translator_service import translate_text
from ..services.text_extractor import extract_text_from_upload


router = APIRouter(prefix="/translate", tags=["Translator"])


@router.post("")
def translate(payload: TranslateIn):
    translated = translate_text(
        text=payload.text,
        target_lang=payload.target_lang,
        source_lang=payload.source_lang
    )
    return {"translated": translated}


@router.post("/file")
async def translate_file(
    files: List[UploadFile] = File(...),
    target_lang: str = Form(...),
    source_lang: str | None = Form(None),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files uploaded")

    combined_text_parts: list[str] = []

    for f in files:
        text = await extract_text_from_upload(f)
        if not text.strip():
            # Skip empty / unreadable
            continue
        # Add a small header per file so user can see which part belongs to which file
        header = f"\n\n### {f.filename}\n\n"
        combined_text_parts.append(header + text)

    if not combined_text_parts:
        raise HTTPException(
            status_code=400,
            detail="Could not extract text from uploaded files",
        )

    combined_text = "\n\n".join(combined_text_parts)

    translated = translate_text(
        text=combined_text,
        target_lang=target_lang,
        source_lang=source_lang
    )

    return {"translated": translated}
