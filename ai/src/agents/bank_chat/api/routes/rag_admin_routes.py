# ai\src\agents\bank_chat\api\routes\rag_admin_routes.py

from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from pathlib import Path
import shutil
import os

from ai.src.agents.bank_chat.config import DOCUMENTS_DIR
from ai.src.agents.bank_chat.rag.ingest import ingest_pdf
from ai.src.clients.vector.qdrant_storage import delete_vectors_by_source

from fastapi import Form
from typing import List
import json
import base64
import tempfile
import uuid
from starlette.responses import FileResponse

# Import your DOCX edit tool
from src.agents.bank_chat.tools.document_edit_docx_tool import (
    edit_word_document_inplace,
    Replacement
)


router = APIRouter(prefix="/rag", tags=["RAG Admin"])


# --------------------------------------------------------
# MODELS
# --------------------------------------------------------

class DocInfo(BaseModel):
    filename: str
    size_kb: float


class DeleteResponse(BaseModel):
    status: str
    deleted_vectors: int


# --------------------------------------------------------
# LIST DOCUMENTS
# --------------------------------------------------------

@router.get("/docs", response_model=list[DocInfo], tags=["RAG Admin"])
def list_documents():
    """List all PDF documents loaded into the RAG system."""
    docs = []
    for file in DOCUMENTS_DIR.glob("*.pdf"):
        size_kb = round(file.stat().st_size / 1024, 2)
        docs.append(DocInfo(filename=file.name, size_kb=size_kb))
    return docs


# --------------------------------------------------------
# UPLOAD DOCUMENT
# --------------------------------------------------------

@router.post("/docs", tags=["RAG Admin"])
async def upload_document(file: UploadFile = File(...)):
    """Upload and ingest a new PDF document into Qdrant."""
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")

    dest_path = DOCUMENTS_DIR / file.filename

    with dest_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    ingest_pdf(dest_path)

    return {"status": "success", "filename": file.filename}


# --------------------------------------------------------
# DELETE DOCUMENT
# --------------------------------------------------------

@router.delete("/docs/{filename}", response_model=DeleteResponse, tags=["RAG Admin"])
def delete_document(filename: str):
    """Delete a document and remove its vectors from Qdrant."""
    file_path = DOCUMENTS_DIR / filename

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Document not found")

    # Remove file
    os.remove(file_path)

    # Remove all vectors tagged with this file
    deleted_count = delete_vectors_by_source(filename)

    return DeleteResponse(status="deleted", deleted_vectors=deleted_count)
# --------------------------------------------------------
# EDIT WORD DOCUMENT (.docx)(manual)
# --------------------------------------------------------

@router.post("/edit-docx", tags=["RAG Admin"])
async def edit_docx_document(
    file: UploadFile = File(...),
    replacements: str = Form(...)
):
    """
    Upload a .docx file and apply text replacements.
    Expected replacements: JSON string of [{"find": "...", "replace": "..."}]
    """

    # Validate file extension
    if not file.filename.lower().endswith(".docx"):
        raise HTTPException(status_code=400, detail="Only .docx files are supported.")

    # Parse replacements JSON input
    try:
        replacement_list = json.loads(replacements)
        replacement_objects = [Replacement(**r) for r in replacement_list]
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid replacements JSON: {e}")

    # Read uploaded file into base64 string
    file_bytes = await file.read()
    file_b64 = base64.b64encode(file_bytes).decode()

    # Call your document-editing tool
    result = edit_word_document_inplace(
        file_base64=file_b64,
        replacements=replacement_objects
    )

    # Decode the edited file
    edited_bytes = base64.b64decode(result["edited_docx_base64"])

    # Save into temporary file for download
    output_name = f"edited_{uuid.uuid4().hex}.docx"
    output_path = tempfile.gettempdir() + f"/{output_name}"

    with open(output_path, "wb") as f:
        f.write(edited_bytes)

    # Return file as download
    return FileResponse(
        output_path,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename="edited_document.docx"
    )
# --------------------------------------------------------
# AI-POWERED EDIT DOCX (Natural Language → Agent → Tool)
# --------------------------------------------------------

from src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from langchain_core.messages import HumanMessage

@router.post("/edit-docx-ai", tags=["RAG Admin"])
async def edit_docx_ai(
    instruction: str = Form(...),
    file: UploadFile = File(...)
):
    """
    Upload a .docx file and give a natural language instruction.
    The agent extracts replacements, calls the docx editor tool,
    and returns the edited .docx file.
    """

    if not file.filename.lower().endswith(".docx"):
        raise HTTPException(status_code=400, detail="Only .docx files are allowed.")

    # Convert DOCX to base64
    file_bytes = await file.read()
    file_b64 = base64.b64encode(file_bytes).decode()

    # Create an ephemeral agent (isolated session for this call)
    agent = create_bank_agent()
    messages = [
        HumanMessage(
            content=f"{instruction}\n\nFILE_BASE64:\n{file_b64}"
        )
    ]

    # Run the agent
    result = run_agent(agent, messages)
    final_message = result["messages"][-1].content
    print("\n========== AGENT FINAL MESSAGE ==========")
    print(final_message)
    print("==========================================\n")

    # Extract edited base64 from agent output
    # The tool returns a dictionary, not a text message
    
    if not isinstance(final_message, dict) or "edited_docx_base64" not in final_message:
        raise HTTPException(
            status_code=500,
            detail=f"Agent did not return edited DOCX. Output: {final_message}"
        )

    edited_b64 = final_message["edited_docx_base64"]
    edited_bytes = base64.b64decode(edited_b64)

    # Save to temp .docx
    output_path = tempfile.gettempdir() + f"/edited_{uuid.uuid4().hex}.docx"
    with open(output_path, "wb") as f:
        f.write(edited_bytes)

    return FileResponse(
        path=output_path,
        filename="edited_document.docx",
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
