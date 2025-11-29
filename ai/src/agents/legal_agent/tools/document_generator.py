# ai/src/agents/legal_agent/tools/document_saver.py
import os
from datetime import datetime

from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool
from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

from ..utils.logger import log

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000") # FIXME .env
OUTPUT_DIR = os.getenv("LEGAL_DOCS_OUTPUT_DIR", "./outputs")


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
    """ Save a legal document as DOCX file """
    try:
        log.info(f"Saving document: {document_title}")

        # Create output directory if it doesn't exist
        os.makedirs(OUTPUT_DIR, exist_ok=True)

        # Generate filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_title = document_title.replace(" ", "_").replace("/", "-")
        filename = f"{safe_title}_{timestamp}.docx"
        filepath = os.path.join(OUTPUT_DIR, filename)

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

        # Save document
        doc.save(filepath)

        log.info(f"Document saved successfully: {filepath}")

        # Build download URL - FIXED: now matches the actual API route
        download_url = f"{API_BASE_URL}/api/legal-agent/download/{filename}"

        return f"Document saved successfully! Download link: {download_url}"

    except Exception as e:
        log.exception(f"Failed to save document: {e}")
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
