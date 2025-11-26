# ai/src/test_ayet.py
import os
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

# --- Import your actual code ---
from src.agents.bank_chat.rag.ingest import ingest_pdf
from src.clients.vector.qdrant_storage import (
    delete_vectors_by_source,
    list_document_sources,
)
from src.agents.bank_chat.config import DOCUMENTS_DIR

# -------------------------------------------------------
# Ensure the bank_docs folder exists
# -------------------------------------------------------
DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)

# -------------------------------------------------------
# FastAPI test app
# -------------------------------------------------------
app = FastAPI(title="Ayet RAG Test Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "message": "Ayet RAG Test Server running",
        "endpoints": [
            "POST /ayet/rag/docs          → Upload + ingest PDF",
            "GET /ayet/rag/docs           → List indexed documents",
            "DELETE /ayet/rag/docs/{name} → Delete one PDF from Qdrant",
        ],
    }


# -------------------------------------------------------
# 1. UPLOAD + INGEST PDF
# -------------------------------------------------------
@app.post("/ayet/rag/docs")
async def upload_and_ingest(file: UploadFile = File(...)):
    """Upload a PDF and ingest its text into Qdrant."""
    filename = file.filename

    if not filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files allowed.")

    save_path = DOCUMENTS_DIR / filename

    # Save the uploaded file
    try:
        contents = await file.read()
        with open(save_path, "wb") as f:
            f.write(contents)
    except Exception as e:
        raise HTTPException(500, f"Failed to save file: {e}")

    # Ingest into Qdrant
    try:
        ingest_pdf(save_path)
    except Exception as e:
        raise HTTPException(500, f"Failed to ingestPDF: {str(e)}")

    return {"status": "success", "file": filename}


# -------------------------------------------------------
# 2. LIST ALL DOCUMENTS IN QDRANT
# -------------------------------------------------------
@app.get("/ayet/rag/docs")
def list_docs():
    """Return all PDF sources stored in Qdrant."""
    sources = list_document_sources()
    return {"count": len(sources), "documents": sources}


# -------------------------------------------------------
# 3. DELETE ONE DOCUMENT FROM QDRANT
# -------------------------------------------------------
@app.delete("/ayet/rag/docs/{filename}")
def delete_doc(filename: str):
    """Delete all vectors associated with a PDF."""
    deleted = delete_vectors_by_source(filename)

    return {
        "deleted_vectors": deleted,
        "source": filename,
        "status": "success" if deleted > 0 else "not_found",
    }
