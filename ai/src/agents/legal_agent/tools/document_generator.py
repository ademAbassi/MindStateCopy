# ai/src/agents/legal_agent/tools/document_generator.py
import os
from datetime import datetime
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..utils.logger import log


class DocumentGeneratorInput(BaseModel):
    """ Input schema for legal document generation """

    document_type: str = Field(
        description="Type of document to generate (e.g., 'contrat de crédit', 'mise en demeure', 'contrat de crédit-bail', 'garantie')"
    )

    document_details: str = Field(
        description=(
            "All relevant details needed to generate the document, including: "
            "parties involved (names, IDs, addresses), amounts, dates, terms, conditions, "
            "and any specific clauses or requirements. Format as structured text."
        )
    )

    legal_context: str = Field(
        description="Legal context, regulations, and requirements from web search results relevant to this document type in Tunisia"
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
        output_dir = "/mnt/user-data/outputs"
        os.makedirs(output_dir, exist_ok=True)

        # Generate filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_title = document_title.replace(" ", "_").replace("/", "-")
        filename = f"{safe_title}_{timestamp}.docx"
        filepath = os.path.join(output_dir, filename)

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

        return f"Document saved successfully! Download link: computer://{filepath}"

    except Exception as e:
        log.exception(f"Failed to save document: {e}")
        return f"Error saving document: {str(e)}"


# Create the structured tool
document_generator_tool = StructuredTool(
    name="generate_legal_document",
    description=(
        "Generate legal documents such as contracts (crédit, crédit-bail, garanties), "
        "mise en demeure, and other legal communications based on current Tunisian law. "
        "Use this tool ONLY after gathering all required information from the user "
        "and conducting web search for relevant legal context."
    ),
    func=save_document_func,
    args_schema=DocumentGeneratorInput
)
