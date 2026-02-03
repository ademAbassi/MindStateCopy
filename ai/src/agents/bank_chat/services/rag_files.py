# ai/src/agents/bank_chat/services/rag_files.py
from typing import List, Dict, Any

from ai.src.clients.object.minio_storage import (
    upload_file,
    download_file,
    delete_file,
    list_objects,
    object_exists,
    minio_client,
    MINIO_BUCKET
)
from ..config import MINIO_BANK_DOCS_PREFIX, TEMP_DIR
from ..utils.logger import log


def upload_pdf_to_minio(file_bytes: bytes, filename: str) -> str:
    """
    Upload PDF to MinIO with bank_docs/ prefix.
    
    Args:
        file_bytes: PDF file content as bytes
        filename: Original filename (e.g., "policy.pdf")
    
    Returns:
        Object name in MinIO (e.g., "bank_docs/policy.pdf")
    """
    # Create temporary file to upload
    temp_path = TEMP_DIR / filename
    
    log.info(f"[RAG_FILES] Starting upload for {filename} ({len(file_bytes)} bytes)")
    
    try:
        # Write bytes to temp file
        with open(temp_path, "wb") as f:
            f.write(file_bytes)
        
        # Upload to MinIO with prefix
        object_name = f"{MINIO_BANK_DOCS_PREFIX}{filename}"
        log.info(f"[RAG_FILES] Uploading to MinIO: {object_name}")
        
        upload_file(str(temp_path), object_name=object_name, bucket_name=MINIO_BUCKET)
        
        log.info(f"[RAG_FILES] Successfully uploaded: {object_name}")
        return object_name
    
    except Exception as e:
        log.info(f"[RAG_FILES] Error during upload: {type(e).__name__}: {str(e)}")
        raise
    
    finally:
        # Clean up temp file
        if temp_path.exists():
            temp_path.unlink()
            log.info(f"[RAG_FILES] Cleaned up temp file: {temp_path}")


def download_pdf_to_temp(filename: str) -> str:
    """
    Download PDF from MinIO to temporary file.
    
    Args:
        filename: Original filename (e.g., "policy.pdf")
    
    Returns:
        Path to temporary file
    
    Note:
        Caller is responsible for cleaning up the temp file after use.
    """
    object_name = f"{MINIO_BANK_DOCS_PREFIX}{filename}"
    temp_path = TEMP_DIR / filename
    
    log.info(f"[RAG_FILES] Downloading {object_name} from MinIO")
    
    # Download from MinIO to temp file
    download_file(object_name, str(temp_path), bucket_name=MINIO_BUCKET)
    
    log.info(f"[RAG_FILES] Downloaded to: {temp_path}")
    return str(temp_path)


def list_pdfs_in_minio() -> List[Dict[str, Any]]:
    """
    List all PDFs in MinIO under bank_docs/ prefix with metadata.
    
    Returns:
        List of dicts with keys: filename, size_kb
    """
    log.info(f"[RAG_FILES] Listing PDFs under prefix: {MINIO_BANK_DOCS_PREFIX}")
    
    # List all objects under the prefix
    object_names = list_objects(prefix=MINIO_BANK_DOCS_PREFIX, bucket_name=MINIO_BUCKET)
    
    log.info(f"[RAG_FILES] Found {len(object_names)} objects under prefix")
    
    pdfs = []
    for obj_name in object_names:
        # Extract filename from object name (remove prefix)
        if obj_name.startswith(MINIO_BANK_DOCS_PREFIX):
            filename = obj_name[len(MINIO_BANK_DOCS_PREFIX):]
            
            # Only include PDF files
            if filename.lower().endswith(".pdf"):
                # Get object metadata
                try:
                    stat = minio_client.stat_object(MINIO_BUCKET, obj_name)
                    size_kb = round(stat.size / 1024, 2)
                    
                    pdfs.append({
                        "filename": filename,
                        "size_kb": size_kb
                    })
                except Exception as e:
                    log.info(f"[RAG_FILES] Could not get metadata for {obj_name}: {e}")
                    # Include file anyway with unknown size
                    pdfs.append({
                        "filename": filename,
                        "size_kb": 0
                    })
    
    log.info(f"[RAG_FILES] Found {len(pdfs)} PDF files")
    return pdfs


def delete_pdf_from_minio(filename: str) -> bool:
    """
    Delete PDF from MinIO.
    
    Args:
        filename: Original filename (e.g., "policy.pdf")
    
    Returns:
        True if successful, False otherwise
    """
    object_name = f"{MINIO_BANK_DOCS_PREFIX}{filename}"
    
    log.info(f"[RAG_FILES] Deleting {object_name} from MinIO")
    
    try:
        delete_file(object_name, bucket_name=MINIO_BUCKET)
        log.info(f"[RAG_FILES] Successfully deleted: {object_name}")
        return True
    except Exception as e:
        log.info(f"[RAG_FILES] Error deleting {object_name}: {e}")
        return False


def pdf_exists_in_minio(filename: str) -> bool:
    """
    Check if PDF exists in MinIO.
    
    Args:
        filename: Original filename (e.g., "policy.pdf")
    
    Returns:
        True if exists, False otherwise
    """
    object_name = f"{MINIO_BANK_DOCS_PREFIX}{filename}"
    exists = object_exists(object_name, bucket_name=MINIO_BUCKET)
    log.info(f"[RAG_FILES] Checking {object_name} exists: {exists}")
    return exists
