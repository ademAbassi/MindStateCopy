#ai\src\agents\bank_chat\api\routes\docx_routes.py

from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from starlette.responses import FileResponse
from pathlib import Path
from typing import List
import json
import base64
import tempfile
import uuid
from io import BytesIO

from docx import Document
from langchain_core.messages import HumanMessage
from ai.src.agents.bank_chat.tools.doc_edit_tool import apply_doc_edits_tool

from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from ai.src.agents.bank_chat.tools.document_edit_docx_tool import (
    edit_word_document_inplace,
    Replacement
)

router = APIRouter(prefix="/docx", tags=["DOCX"])



# ----------------------------
# Helper functions
# ----------------------------

def extract_docx_text(file_bytes: bytes) -> str:
    doc = Document(BytesIO(file_bytes))
    return "\n".join([p.text for p in doc.paragraphs])


def apply_edits_to_docx(file_bytes: bytes, operations):
    doc = Document(BytesIO(file_bytes))

    for para in doc.paragraphs:
        for op in operations:
            if op["find"] in para.text:
                para.text = para.text.replace(op["find"], op["replace"])

    out = BytesIO()
    doc.save(out)
    return out.getvalue()


# ----------------------------
# Manual DOCX editing endpoint
# ----------------------------

@router.post("/edit-docx")
async def edit_docx_document(
    file: UploadFile = File(...),
    replacements: str = Form(...)
):
    if not file.filename.lower().endswith(".docx"):
        raise HTTPException(400, "Only .docx files supported.")

    try:
        r_list = json.loads(replacements)
        replacement_objects = [Replacement(**r) for r in r_list]
    except Exception as e:
        raise HTTPException(400, f"Invalid replacements JSON: {e}")

    file_bytes = await file.read()
    file_b64 = base64.b64encode(file_bytes).decode()

    result = edit_word_document_inplace(
        file_base64=file_b64,
        replacements=replacement_objects
    )

    edited_bytes = base64.b64decode(result["edited_docx_base64"])

    output_path = Path(tempfile.gettempdir()) / f"edited_{uuid.uuid4().hex}.docx"
    output_path.write_bytes(edited_bytes)

    return FileResponse(
        path=str(output_path),
        filename="edited_document.docx",
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )


# ----------------------------
# AI-powered DOCX editing
# ----------------------------

@router.post("/edit-docx-ai")
async def edit_docx_ai(
    instruction: str = Form(...),
    file: UploadFile = File(...)
):
    if not file.filename.lower().endswith(".docx"):
        raise HTTPException(400, "Only .docx files allowed.")

    # Read original DOCX bytes
    file_bytes = await file.read()

    # Extract readable text for the LLM
    doc_text = extract_docx_text(file_bytes)

    # Prepare payload for LLM
    payload = {
        "instruction": instruction,
        "document_text": doc_text
    }

    # Create agent
    agent = create_bank_agent()

    # Send payload to model → expecting JSON { "operations": [...] }
    messages = [HumanMessage(content=json.dumps(payload))]
    result = run_agent(agent, messages)
    final_raw = result["messages"][-1].content

    # Convert LLM output (string) → Python dict
    try:
        final = json.loads(final_raw)
    except Exception:
        raise HTTPException(500, f"Agent returned invalid JSON: {final_raw}")

    if "operations" not in final:
        raise HTTPException(500, "Missing 'operations' key in LLM output")

 

    # Convert the uploaded file into base64
    file_b64 = base64.b64encode(file_bytes).decode()

    # Invoke the tool to apply edits
    edited_b64 = apply_doc_edits_tool.invoke({
        "file_base64": file_b64,
        "operations": final["operations"]
    })

    # Convert edited doc back to bytes
    edited_bytes = base64.b64decode(edited_b64)

    # Save to temporary file for download
    output_path = Path(tempfile.gettempdir()) / f"edited_{uuid.uuid4().hex}.docx"
    output_path.write_bytes(edited_bytes)

    # Return the edited file to the user
    return FileResponse(
        path=str(output_path),
        filename="edited_document.docx",
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )

