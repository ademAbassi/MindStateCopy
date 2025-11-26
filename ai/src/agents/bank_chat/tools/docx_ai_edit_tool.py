import base64
import tempfile
from pydantic import BaseModel, Field
from docx import Document
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from src.agents.bank_chat.config import OPENAI_API_KEY, MODEL


class AIDocxEditInput(BaseModel):
    file_base64: str = Field(..., description="Base64 encoded .docx file")
    instruction: str = Field(..., description="Natural language instruction describing what to change")


def edit_docx_ai(file_base64: str, instruction: str):
    # Decode DOCX
    file_bytes = base64.b64decode(file_base64)
    with tempfile.NamedTemporaryFile(delete=False, suffix=".docx") as tmp:
        tmp.write(file_bytes)
        doc_path = tmp.name

    doc = Document(doc_path)

    # Extract text
    full_text = []
    for paragraph in doc.paragraphs:
        full_text.append(paragraph.text)
    full_text = "\n".join(full_text)

    # Call LLM to rewrite text
    llm = ChatOpenAI(model=MODEL, api_key=OPENAI_API_KEY, temperature=0)

    prompt = f"""
    You are an expert document editor.
    Here is the document text:
    ------------------------
    {full_text}
    ------------------------

    Apply the following instruction:
    "{instruction}"

    Return ONLY the fully edited text.
    """

    edited_text = llm.invoke(prompt).content

    # Build new DOCX
    new_doc = Document()
    for line in edited_text.split("\n"):
        new_doc.add_paragraph(line)

    out_path = doc_path.replace(".docx", "_edited.docx")
    new_doc.save(out_path)

    # Base64 encode the new file
    with open(out_path, "rb") as f:
        edited_b64 = base64.b64encode(f.read()).decode()

    return {
        "status": "success",
        "edited_docx_base64": edited_b64
    }


ai_edit_docx_tool = StructuredTool(
    name="ai_edit_docx",
    description="Edit a .docx file using AI. Provide natural instructions like 'Replace John Doe with Nour Sfar and update the date'.",
    func=edit_docx_ai,
    args_schema=AIDocxEditInput,
)
