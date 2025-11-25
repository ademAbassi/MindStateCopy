# ai/src/agents/bank_chat/api/rag_admin_routes.py

from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from pathlib import Path
import shutil
import os

from ai.src.agents.bank_chat.config import DOCUMENTS_DIR
from ai.src.agents.bank_chat.rag.ingest import ingest_pdf
from ai.src.clients.vector.qdrant_storage import delete_vectors_by_source

router = APIRouter(prefix="/api/bank_chat")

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
