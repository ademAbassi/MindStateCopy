# ai/src/translator/services/text_extractor.py
from fastapi import UploadFile
from io import BytesIO
import os

from pypdf import PdfReader
from docx import Document
import pandas as pd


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
            # You can adjust this to be less verbose if needed
            sheet_texts.append(f"Sheet: {sheet_name}\n{df.to_string(index=False)}")
        return "\n\n".join(sheet_texts)

    # Plain text or anything we can decode as text
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("latin-1", errors="ignore")
