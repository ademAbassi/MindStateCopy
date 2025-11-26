# ai/src/agents/legal_agent/tools/document_generator.py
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


def generate_document(
        document_type: str,
        document_details: str,
        legal_context: str
) -> str:
    """ Generate a legal document based on provided information """
    try:
        log.info(f"Generating document: {document_type}")

        # TODO: Implement document generation logic
        # For now, return placeholder
        return f"Document generation placeholder for: {document_type}"

    except Exception as e:
        log.exception(f"Failed to generate document: {e}")
        return f"Error generating document: {str(e)}"


# Create the structured tool
document_generator_tool = StructuredTool(
    name="generate_legal_document",
    description=(
        "Generate legal documents such as contracts (crédit, crédit-bail, garanties), "
        "mise en demeure, and other legal communications based on current Tunisian law. "
        "Use this tool ONLY after gathering all required information from the user "
        "and conducting web search for relevant legal context."
    ),
    func=generate_document,
    args_schema=DocumentGeneratorInput
)