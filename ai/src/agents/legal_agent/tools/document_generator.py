# ai/src/agents/legal_agent/tools/document_generator.py
import os
import re
import tempfile
from datetime import datetime

from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool
from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

from ..utils.logger import log

from ai.src.clients.object.minio_storage import (
    upload_file,
    get_presigned_url,
    MINIO_BUCKET
)


def sanitize_text(text: str) -> str:
    """
    Remove XML-incompatible characters from text.
    DOCX uses XML internally and doesn't accept NULL bytes or control characters.
    """
    # Remove NULL bytes and control characters (except newline, tab, carriage return)
    # Control characters are in ranges: 0x00-0x08, 0x0B-0x0C, 0x0E-0x1F
    cleaned = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text)
    return cleaned


class DocumentSaverInput(BaseModel):
    """Input schema for saving legal documents."""

    document_content: str = Field(
        description="The full text content of the legal document to save"
    )

    document_title: str = Field(
        description="Title/name of the document (e.g., 'Mise_en_demeure_Ahmed_Ben_Salem')"
    )

    document_type: str = Field(
        description="Type of document (e.g., 'mise en demeure', 'contrat de crédit')"
    )


def save_document_func(
        document_content: str,
        document_title: str,
        document_type: str
) -> str:
    """Save a legal document as DOCX file to MinIO storage."""
    try:
        log.info(f"[SAVE_DOC_TOOL] Saving document to MinIO: {document_title}")

        # Sanitize inputs to remove XML-incompatible characters
        document_content = sanitize_text(document_content)
        document_title = sanitize_text(document_title)
        document_type = sanitize_text(document_type)

        # Generate filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_title = document_title.replace(" ", "_").replace("/", "-")
        filename = f"{safe_title}_{timestamp}.docx"
        
        # Object path in MinIO
        object_name = f"legal-agent/generated-docs/{filename}"

        # Create DOCX document
        doc = Document()

        # Add title
        title_para = doc.add_heading(document_title, level=1)
        title_para.alignment = WD_ALIGN_PARAGRAPH.CENTER

        # Add document type
        type_para = doc.add_paragraph(f"Type: {document_type}")
        type_para.alignment = WD_ALIGN_PARAGRAPH.CENTER

        # Add separator
        doc.add_paragraph("_" * 50)
        doc.add_paragraph()

        # Add document content (split by paragraphs)
        for paragraph in document_content.split("\n"):
            if paragraph.strip():
                p = doc.add_paragraph(paragraph.strip())
                p.style.font.size = Pt(12)

        # Save to temp file then upload to MinIO
        with tempfile.NamedTemporaryFile(suffix=".docx", delete=False) as tmp_file:
            temp_path = tmp_file.name
            doc.save(temp_path)
        
        try:
            # Upload to MinIO
            upload_file(
                file_path=temp_path,
                object_name=object_name,
                bucket_name=MINIO_BUCKET
            )
            log.info(f"[SAVE_DOC_TOOL] Document uploaded to MinIO: {object_name}")

        finally:
            # Clean up temp file
            if os.path.exists(temp_path):
                os.remove(temp_path)

        return f"Document '{filename}' saved successfully!"

    except Exception as e:
        log.exception(f"[SAVE_DOC_TOOL] Failed to save document: {e}")
        return f"Error saving document: {str(e)}"


# Create the structured tool
save_legal_document_tool = StructuredTool.from_function(
    name="save_legal_document",
    description=(
        "Save a generated legal document as a DOCX file. "
        "Use this tool ONLY after the user has reviewed and approved the document content."
    ),
    func=save_document_func,
    args_schema=DocumentSaverInput
)

