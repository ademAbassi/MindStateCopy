# ai\src\agents\bank_chat\api\routes\rag_admin_routes.py
from fastapi import APIRouter, UploadFile, File, HTTPException
import os
import time
from pathlib import Path

from ..schemas.rag_admin_schema import DocInfo, DeleteResponse
from ...rag.ingest import ingest_pdf
from ...services.rag_files import (upload_pdf_to_minio, download_pdf_to_temp, list_pdfs_in_minio,
                                   delete_pdf_from_minio, pdf_exists_in_minio)
from ...utils.logger import log
from ai.src.clients.vector.qdrant_storage import delete_vectors_by_source, delete_qdrant_collection


router = APIRouter(prefix="/api/bank-agent/rag", tags=["Bank Agent"])


# LIST DOCUMENTS
@router.get("/docs", response_model=list[DocInfo])
def list_documents():
    """List all PDF documents stored in MinIO."""
    try:
        pdfs = list_pdfs_in_minio()
        return [DocInfo(filename=pdf["filename"], size_kb=pdf["size_kb"]) for pdf in pdfs]
    except Exception as e:
        log.exception(f"[RAG_ADMIN] Error listing documents: {e}")
        raise HTTPException(status_code=500, detail=f"Error listing documents: {str(e)}")


# UPLOAD DOCUMENT
@router.post("/docs")
async def upload_document(file: UploadFile = File(...)):
    """Upload and ingest a new PDF document into MinIO and Qdrant."""
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")
    
    temp_file_path = None
    object_name = None
    
    try:
        # Read file bytes
        file_bytes = await file.read()
        
        # Upload to MinIO
        object_name = upload_pdf_to_minio(file_bytes, file.filename)
        log.info(f"[RAG_ADMIN] Uploaded {file.filename} to MinIO as {object_name}")
        
        # Download from MinIO to temp file for processing
        temp_file_path = download_pdf_to_temp(file.filename)
        log.info(f"[RAG_ADMIN] Downloaded to temp file: {temp_file_path}")
        
        # Ingest into Qdrant
        ingest_pdf(Path(temp_file_path), filename=file.filename)
        
        return {"status": "success", "filename": file.filename}
    
    except Exception as e:
        log.exception(f"[RAG_ADMIN] Error uploading document: {e}")
        # Rollback: delete from MinIO if ingestion failed
        if object_name:
            try:
                delete_pdf_from_minio(file.filename)
                log.info(f"[RAG_ADMIN] Rollback: deleted {file.filename} from MinIO")
            except Exception as rollback_err:
                log.error(f"[RAG_ADMIN] Rollback failed: {rollback_err}")
        raise HTTPException(status_code=500, detail=f"Error uploading document: {str(e)}")
    
    finally:
        # Clean up temp file
        if temp_file_path and os.path.exists(temp_file_path):
            try:
                os.remove(temp_file_path)
                log.info(f"[RAG_ADMIN] Cleaned up temp file: {temp_file_path}")
            except Exception as e:
                log.info(f"[RAG_ADMIN] Could not delete temp file {temp_file_path}: {e}")


# DELETE DOCUMENT
@router.delete("/docs/{filename}", response_model=DeleteResponse)
def delete_document(filename: str):
    """Delete a document from MinIO and remove its vectors from Qdrant."""
    
    # Check if file exists in MinIO
    if not pdf_exists_in_minio(filename):
        raise HTTPException(status_code=404, detail="Document not found in MinIO")
    
    try:
        # Remove from MinIO
        success = delete_pdf_from_minio(filename)
        
        if not success:
            raise HTTPException(status_code=500, detail="Failed to delete document from MinIO")
        
        # Remove all vectors tagged with this file
        deleted_count = delete_vectors_by_source(filename)
        log.info(f"[RAG_ADMIN] Successfully deleted: {filename} from Qdrant")

        return DeleteResponse(status="deleted", deleted_vectors=deleted_count)
    
    except HTTPException:
        raise
    except Exception as e:
        log.exception(f"[RAG_ADMIN] Error deleting document: {e}")
        raise HTTPException(status_code=500, detail=f"Error deleting document: {str(e)}")


# RE-INDEX ALL DOCUMENTS
@router.post("/reindex")
def reindex_all_documents():
    """
    Re-embed all documents from MinIO into Qdrant.
    Use when embedding provider or dimension has changed.
    """
    log.info("[RAG_ADMIN] Starting full re-index...")

    try:
        # 1. List all PDFs in MinIO
        pdfs = list_pdfs_in_minio()
        filenames = [pdf["filename"] for pdf in pdfs]
        log.info(f"[RAG_ADMIN] Found {len(filenames)} documents in MinIO to re-index")

        if not filenames:
            return {"status": "success", "message": "No documents found in MinIO", "reindexed": 0, "failed": []}

        # 2. Delete existing Qdrant collection (wipe old vectors + old dimension)
        delete_qdrant_collection()
        log.info("[RAG_ADMIN] Deleted existing Qdrant collection")

        # 3. Re-ingest each PDF
        succeeded = []
        failed = []

        for filename in filenames:
            temp_path = None
            try:
                temp_path = download_pdf_to_temp(filename)
                ingest_pdf(Path(temp_path), filename=filename)
                succeeded.append(filename)
                log.info(f"[RAG_ADMIN] Re-indexed: {filename}")
            except Exception as e:
                log.exception(f"[RAG_ADMIN] Failed to re-index {filename}: {e}")
                failed.append({"filename": filename, "error": str(e)})
            finally:
                if temp_path and os.path.exists(temp_path):
                    try:
                        os.remove(temp_path)
                    except Exception:
                        pass
            
            # Rate limiting workaround for Voyage AI free tier (3 RPM)
            if filename != filenames[-1]:
                log.info("[RAG_ADMIN] Waiting 20 seconds before next ingestion to avoid rate limits...")
                time.sleep(20)

        log.info(f"[RAG_ADMIN] Re-index complete: {len(succeeded)} succeeded, {len(failed)} failed")

        return {
            "status": "success",
            "reindexed": len(succeeded),
            "failed": failed,
            "total": len(filenames),
        }

    except Exception as e:
        log.exception(f"[RAG_ADMIN] Re-index failed: {e}")
        raise HTTPException(status_code=500, detail=f"Re-index failed: {str(e)}")
