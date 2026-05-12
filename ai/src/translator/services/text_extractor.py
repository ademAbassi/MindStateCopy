# ai/src/translator/services/text_extractor.py
from fastapi import UploadFile
from io import BytesIO
import os
from dotenv import load_dotenv

from pypdf import PdfReader
from pypdf import errors
from docx import Document
import pandas as pd

try:
    from mistralai import Mistral  # type: ignore  # v1 + v2 keep this path
    _MISTRAL_AVAILABLE = True
except ImportError:
    try:
        from mistralai.client import Mistral  # type: ignore  # fallback for some v2 layouts
        _MISTRAL_AVAILABLE = True
    except ImportError:
        Mistral = None  # type: ignore
        _MISTRAL_AVAILABLE = False


load_dotenv()
mistral_api_key = os.getenv("MISTRAL_API_KEY")

def _is_scanned_pdf(content: bytes) -> bool:
    """ Check if PDF is scanned/image-based by checking if text extraction yields minimal content """
    try:
        reader = PdfReader(BytesIO(content))
        total_text = ""
        for page in reader.pages:
            total_text += page.extract_text() or ""

        # If extracted text is very short or empty, likely a scanned PDF
        return len(total_text.strip()) < 50

    except (errors.PdfReadError, ValueError):
        # Corrupt PDF, encrypted, malformed, etc.
        return True


async def _extract_with_mistral_ocr(content: bytes, filename: str) -> str:
    """ Use Mistral OCR to extract text from scanned/image-based PDFs """
    if not _MISTRAL_AVAILABLE:
        raise RuntimeError("mistralai SDK not installed — OCR fallback disabled")
    if not mistral_api_key:
        raise ValueError("MISTRAL_API_KEY environment variable is not set")

    client = Mistral(api_key=mistral_api_key)

    # Upload PDF to Mistral Cloud
    # noinspection PyTypeChecker
    uploaded_file = client.files.upload(
        file={
            "file_name": filename,
            "content": content,
        },
        purpose="ocr"
    )

    # Get signed URL for OCR
    signed_url = client.files.get_signed_url(file_id=uploaded_file.id)

    # Run OCR using the signed URL
    ocr_response = client.ocr.process(
        model="mistral-ocr-latest",
        document={
            "type": "document_url",
            "document_url": signed_url.url,
        },
        include_image_base64=False  # set True if you want image base64 too
    )

    # Extract text from OCR response
    if hasattr(ocr_response, "pages") and ocr_response.pages:
        full_text = "\n\n".join(page.markdown for page in ocr_response.pages)
        return full_text

    raise ValueError("Could not extract text from Mistral OCR response")


async def extract_text_from_upload(file: UploadFile) -> str:
    content = await file.read()
    ext = (os.path.splitext(file.filename)[1] or "").lower()

    # PDF
    if ext == ".pdf":
        reader = PdfReader(BytesIO(content))
        texts = []
        for page in reader.pages:
            texts.append(page.extract_text() or "")
        extracted_text = "\n\n".join(texts)

        # If the PDF appears to be scanned (very little text), use Mistral OCR
        if _is_scanned_pdf(content):
            try:
                return await _extract_with_mistral_ocr(content, file.filename)
            except Exception as e:
                # If OCR fails, return whatever we got from regular extraction
                print(f"Mistral OCR failed: {e}. Falling back to regular extraction.")
                return extracted_text

        return extracted_text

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
