from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool
import base64
import tempfile
from docx import Document


class Replacement(BaseModel):
    find: str = Field(..., description="Exact text to find in the document")
    replace: str = Field(..., description="Text to replace it with")


class WordEditInput(BaseModel):
    file_base64: str = Field(..., description="Base64-encoded .docx file")
    replacements: list[Replacement] = Field(
        ..., description="List of text replacements to apply"
    )


def replace_in_paragraph(paragraph, replacements):
    for run in paragraph.runs:
        for rep in replacements:
            if rep.find in run.text:
                run.text = run.text.replace(rep.find, rep.replace)


def replace_in_table(table, replacements):
    for row in table.rows:
        for cell in row.cells:
            replace_in_block(cell, replacements)


def replace_in_block(block, replacements):
    for paragraph in block.paragraphs:
        replace_in_paragraph(paragraph, replacements)

    for table in block.tables:
        replace_in_table(table, replacements)


def edit_word_document_inplace(file_base64: str, replacements: list[Replacement]):
    file_bytes = base64.b64decode(file_base64)

    with tempfile.NamedTemporaryFile(delete=False, suffix=".docx") as tmp:
        tmp.write(file_bytes)
        doc_path = tmp.name

    doc = Document(doc_path)

    replace_in_block(doc, replacements)

    for section in doc.sections:
        replace_in_block(section.header, replacements)
        replace_in_block(section.footer, replacements)

    out_path = doc_path.replace(".docx", "_edited.docx")
    doc.save(out_path)

    with open(out_path, "rb") as f:
        edited_b64 = base64.b64encode(f.read()).decode()

    return {
        "status": "success",
        "edited_docx_base64": edited_b64
    }


edit_word_tool = StructuredTool(
    name="edit_word_document_inplace",
    description=(
        "Edit a Word (.docx) document in-place. "
        "The user must provide the .docx file as base64 and a list of replacements."
    ),
    func=edit_word_document_inplace,
    args_schema=WordEditInput,
)
