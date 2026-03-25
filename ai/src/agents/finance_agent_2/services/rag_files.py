# ai/src/agents/finance_agent2/services/rag_files.py
"""
Service for managing RAG document files in MinIO storage.
Mirrors the bank_chat rag_files pattern.
"""
from pathlib import Path
from typing import Dict, Any, Optional, List

from ai.src.clients.object.minio_storage import (
    upload_file,
    download_file,
    delete_file,
    list_objects,
    object_exists,
    minio_client,
    MINIO_BUCKET,
)
from ..config import MINIO_FINANCE_DOCS_PREFIX, TEMP_DIR
from ..utils.logger import log


def upload_pdf_to_minio(file_bytes: bytes, filename: str) -> str:
    """
    Upload a PDF to MinIO with finance_docs/ prefix.

    Args:
        file_bytes: PDF file content as bytes
        filename:   Original filename (e.g. "report.pdf")

    Returns:
        Object name in MinIO (e.g. "finance_docs/report.pdf")
    """
    temp_path = TEMP_DIR / filename

    log.info(f"[RAG_FILES] Starting upload for {filename} ({len(file_bytes)} bytes)")

    try:
        with open(temp_path, "wb") as f:
            f.write(file_bytes)

        object_name = f"{MINIO_FINANCE_DOCS_PREFIX}{filename}"
        log.info(f"[RAG_FILES] Uploading to MinIO: {object_name}")

        upload_file(str(temp_path), object_name=object_name, bucket_name=MINIO_BUCKET)

        log.info(f"[RAG_FILES] ✅ Successfully uploaded: {object_name}")
        return object_name

    except Exception as e:
        log.error(f"[RAG_FILES] Error during upload: {type(e).__name__}: {e}")
        raise

    finally:
        if temp_path.exists():
            temp_path.unlink()
            log.info(f"[RAG_FILES] Cleaned up temp file: {temp_path}")


def download_pdf_to_temp(filename: str) -> str:
    """
    Download a PDF from MinIO to a temporary file.

    Args:
        filename: Original filename (e.g. "report.pdf")

    Returns:
        Path to the temporary file.

    Note:
        Caller is responsible for cleaning up the temp file after use.
    """
    object_name = f"{MINIO_FINANCE_DOCS_PREFIX}{filename}"
    temp_path = TEMP_DIR / filename

    log.info(f"[RAG_FILES] Downloading {object_name} from MinIO")

    download_file(object_name, str(temp_path), bucket_name=MINIO_BUCKET)

    log.info(f"[RAG_FILES] Downloaded to: {temp_path}")
    return str(temp_path)


def list_pdfs_in_minio() -> List[Dict[str, Any]]:
    """
    List all PDFs in MinIO under finance_docs/ prefix with metadata.

    Returns:
        List of dicts with keys: filename, size_kb
    """
    log.info(f"[RAG_FILES] Listing PDFs under prefix: {MINIO_FINANCE_DOCS_PREFIX}")

    object_names = list_objects(prefix=MINIO_FINANCE_DOCS_PREFIX, bucket_name=MINIO_BUCKET)
    log.info(f"[RAG_FILES] Found {len(object_names)} objects under prefix")

    pdfs = []
    for obj_name in object_names:
        if obj_name.startswith(MINIO_FINANCE_DOCS_PREFIX):
            filename = obj_name[len(MINIO_FINANCE_DOCS_PREFIX):]

            if filename.lower().endswith(".pdf"):
                try:
                    stat = minio_client.stat_object(MINIO_BUCKET, obj_name)
                    size_kb = round(stat.size / 1024, 2)

                    pdfs.append({
                        "filename": filename,
                        "size_kb": size_kb,
                    })
                except Exception as e:
                    log.warning(f"[RAG_FILES] Could not get metadata for {obj_name}: {e}")
                    pdfs.append({"filename": filename, "size_kb": 0})

    log.info(f"[RAG_FILES] Found {len(pdfs)} PDF files")
    return pdfs


def delete_pdf_from_minio(filename: str) -> bool:
    """
    Delete a PDF from MinIO.

    Args:
        filename: Original filename (e.g. "report.pdf")

    Returns:
        True if successful, False otherwise.
    """
    object_name = f"{MINIO_FINANCE_DOCS_PREFIX}{filename}"

    log.info(f"[RAG_FILES] Deleting {object_name} from MinIO")

    try:
        delete_file(object_name, bucket_name=MINIO_BUCKET)
        log.info(f"[RAG_FILES] ✅ Successfully deleted: {object_name}")
        return True
    except Exception as e:
        log.error(f"[RAG_FILES] Error deleting {object_name}: {e}")
        return False


def pdf_exists_in_minio(filename: str) -> bool:
    """
    Check if a PDF exists in MinIO.

    Args:
        filename: Original filename (e.g. "report.pdf")

    Returns:
        True if exists, False otherwise.
    """
    object_name = f"{MINIO_FINANCE_DOCS_PREFIX}{filename}"
    exists = object_exists(object_name, bucket_name=MINIO_BUCKET)
    log.info(f"[RAG_FILES] Checking {object_name} exists: {exists}")
    return exists
