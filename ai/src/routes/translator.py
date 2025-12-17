from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel
from typing import List
from io import BytesIO
import os

from pypdf import PdfReader
from docx import Document
import pandas as pd
from openai import OpenAI

client = OpenAI()

router = APIRouter(prefix="/translate", tags=["Translator"])


# ---------- TEXT TRANSLATION ----------

class TranslateIn(BaseModel):
    text: str
    target_lang: str
    source_lang: str | None = None


@router.post("")
def translate(payload: TranslateIn):
    sys = f"""
You are MindState Translator AI.

YOUR ONLY TASK is to translate text.

STRICT RULES (NON-NEGOTIABLE):
- Translate the input EXACTLY
- NEVER respond like a chatbot
- NEVER add greetings, questions, or explanations
- NEVER reformulate or improve the text
- NEVER change meaning, tone, or intent
- Preserve formatting, punctuation, numbers, and names
- If the input is already in the target language, return it unchanged
- Output ONLY the translated text. No extra words.

Target language: {payload.target_lang}
"""

    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": sys},
            {"role": "user", "content": payload.text},
        ],
    )
    return {"translated": resp.choices[0].message.content.strip()}


# ---------- FILE TEXT EXTRACTION HELPERS ----------

async def extract_text_from_upload(file: UploadFile) -> str:
    content = await file.read()
    ext = (os.path.splitext(file.filename)[1] or "").lower()

    # PDF
    if ext == ".pdf":
        reader = PdfReader(BytesIO(content))
        texts = []
        for page in reader.pages:
            texts.append(page.extract_text() or "")
        return "\n\n".join(texts)

    # Word (docx)
    if ext == ".docx":
        doc = Document(BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs)

    # Excel
    if ext in (".xlsx", ".xls"):
        excel = pd.read_excel(BytesIO(content), sheet_name=None)
        sheet_texts = []
        for sheet_name, df in excel.items():
            sheet_texts.append(f"Sheet: {sheet_name}\n{df.to_string(index=False)}")
        return "\n\n".join(sheet_texts)

    # Plain text
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("latin-1", errors="ignore")


# ---------- FILE TRANSLATION ENDPOINT ----------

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
            continue
        header = f"\n\n### {f.filename}\n\n"
        combined_text_parts.append(header + text)

    if not combined_text_parts:
        raise HTTPException(
            status_code=400,
            detail="Could not extract text from uploaded files",
        )

    combined_text = "\n\n".join(combined_text_parts)

    sys = f"""
You are MindState Translator AI.

YOUR ONLY TASK is to translate text.

STRICT RULES (NON-NEGOTIABLE):
- Translate the input EXACTLY
- NEVER respond like a chatbot
- NEVER add greetings, questions, or explanations
- NEVER reformulate or improve the text
- NEVER change meaning, tone, or intent
- Preserve formatting, punctuation, numbers, and names
- Output ONLY the translated text. No extra words.

Target language: {target_lang}
"""

    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": sys},
            {"role": "user", "content": combined_text},
        ],
    )

    return {"translated": resp.choices[0].message.content.strip()}