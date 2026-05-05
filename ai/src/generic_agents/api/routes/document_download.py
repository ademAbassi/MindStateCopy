# ai/src/generic_agents/api/routes/document_download.py
"""
Endpoint to download generated documents (Word/PDF).
"""
import os
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from ...tools.document_generator import GENERATED_FILES_DIR

router = APIRouter(prefix="/documents", tags=["Documents"])

MIME_TYPES = {
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pdf": "application/pdf",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
}


@router.get("/download/{filename}")
async def download_document(filename: str):
    """Download a generated document by filename."""
    # Prevent path traversal
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")

    filepath = os.path.join(GENERATED_FILES_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Document not found")

    ext = os.path.splitext(filename)[1].lower()
    media_type = MIME_TYPES.get(ext, "application/octet-stream")

    return FileResponse(
        path=filepath,
        filename=filename,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
