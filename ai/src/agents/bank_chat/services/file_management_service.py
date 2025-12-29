# ai/src/agents/bank_chat/services/file_management_service.py
import os
from typing import List, Dict, Any
from pathlib import Path

from ai.src.clients.object.minio_storage import (
    upload_file,
    download_file,
    delete_file,
    list_objects,
    object_exists,
    minio_client,
    MINIO_BUCKET
)
from ai.src.agents.bank_chat.config import MINIO_BANK_DOCS_PREFIX, TEMP_DIR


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
    
    print(f"📤 [UPLOAD] Starting upload for {filename}")
    print(f"   Temp path: {temp_path}")
    print(f"   File size: {len(file_bytes)} bytes")
    
    try:
        # Write bytes to temp file
        with open(temp_path, "wb") as f:
            f.write(file_bytes)
        
        print(f"   ✓ Wrote temp file: {temp_path}")
        
        # Upload to MinIO with prefix
        object_name = f"{MINIO_BANK_DOCS_PREFIX}{filename}"
        print(f"   Uploading to MinIO: {object_name} in bucket {MINIO_BUCKET}")
        
        upload_file(str(temp_path), object_name=object_name, bucket_name=MINIO_BUCKET)
        
        print(f"   ✅ Successfully uploaded to MinIO: {object_name}")
        return object_name
    
    except Exception as e:
        print(f"   ❌ Error during upload: {type(e).__name__}: {str(e)}")
        raise
    
    finally:
        # Clean up temp file
        if temp_path.exists():
            temp_path.unlink()
            print(f"   🧹 Cleaned up temp file: {temp_path}")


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
    
    print(f"📥 [DOWNLOAD] Downloading {object_name} from MinIO")
    
    # Download from MinIO to temp file
    download_file(object_name, str(temp_path), bucket_name=MINIO_BUCKET)
    
    print(f"   ✓ Downloaded to: {temp_path}")
    return str(temp_path)


def list_pdfs_in_minio() -> List[Dict[str, Any]]:
    """
    List all PDFs in MinIO under bank_docs/ prefix with metadata.
    
    Returns:
        List of dicts with keys: filename, size_kb
    """
    print(f"📋 [LIST] Listing PDFs in MinIO under prefix: {MINIO_BANK_DOCS_PREFIX}")
    
    # List all objects under the prefix
    object_names = list_objects(prefix=MINIO_BANK_DOCS_PREFIX, bucket_name=MINIO_BUCKET)
    
    print(f"   Found {len(object_names)} objects under prefix")
    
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
                    print(f"Warning: Could not get metadata for {obj_name}: {e}")
                    # Include file anyway with unknown size
                    pdfs.append({
                        "filename": filename,
                        "size_kb": 0
                    })
    
    print(f"   ✓ Found {len(pdfs)} PDF files")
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
    
    print(f"🗑️  [DELETE] Deleting {object_name} from MinIO")
    
    try:
        delete_file(object_name, bucket_name=MINIO_BUCKET)
        print(f"   ✅ Successfully deleted from MinIO")
        return True
    except Exception as e:
        print(f"   ❌ Error deleting {object_name} from MinIO: {e}")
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
    print(f"🔍 [EXISTS] Checking {object_name}: {exists}")
    return exists
