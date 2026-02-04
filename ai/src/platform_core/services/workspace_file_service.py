# ai/src/platform_core/services/workspace_file_service.py
from typing import Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, UploadFile
from datetime import datetime
import tempfile
import os

from ..db.models import Workspace
from ..utils.logger import log
from ai.src.agents.recruiter.services.file_handler import file_handler
from ai.src.clients.object.minio_storage import upload_file, delete_file as minio_delete_file
from ai.src.generic_agents.db.models import WorkspaceFile


def _save_workspace_file(file, workspace_id: str) -> str:
    """ Save uploaded file to MinIO under a specific workspace (e.g. "workspaces/<id>/20251203_101500_doc.pdf") """
    try:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        original_filename = getattr(file, "filename", "unknown")
        unique_filename = f"{timestamp}_{original_filename}"

        folder = f"workspaces/{workspace_id}"
        object_name = f"{folder}/{unique_filename}"

        if hasattr(file, "file"):
            content = file.file.read()
            file_size_bytes = len(content)
        else:
            raise ValueError("Invalid file object: expected UploadFile")

        with tempfile.NamedTemporaryFile(delete=False) as temp_file:
            temp_file.write(content)
            temp_path = temp_file.name

        try:
            upload_file(temp_path, object_name)
            log.info(f"Workspace file uploaded to MinIO: {object_name}")
            return object_name, file_size_bytes
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)

    except Exception as e:
        log.error(f"Failed to save workspace file to MinIO: {e}")
        raise IOError(f"Failed to save workspace file: {e}")


def upload_file_to_workspace(db: Session, workspace_id: str, file: UploadFile, uploaded_by: Optional[str] = None,) -> WorkspaceFile:
    # Ensure workspace exists
    workspace = (
        db.query(Workspace)
        .filter(Workspace.id == workspace_id)
        .first()
    )
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    # Save in MinIO under workspaces/{workspace_id}/...
    object_name,file_size_bytes = _save_workspace_file(file, workspace_id)

    ws_file = WorkspaceFile(
        workspace_id=workspace_id,
        filename=file.filename or "unknown",
        content_type=file.content_type,
        object_path=object_name,
        uploaded_by=uploaded_by,
        file_size_bytes=file_size_bytes,
    )

    db.add(ws_file)
    db.commit()
    db.refresh(ws_file)

    log.info(
        f"Workspace file created: {ws_file.id} "
        f"for workspace {workspace_id} at {object_name}"
    )
    return ws_file


def list_files(db: Session, workspace_id: str) -> list[WorkspaceFile]:
    # Optional: ensure workspace exists
    exists = (
        db.query(Workspace.id)
        .filter(Workspace.id == workspace_id)
        .first()
    )
    if not exists:
        raise HTTPException(status_code=404, detail="Workspace not found")

    return (
        db.query(WorkspaceFile)
        .filter(WorkspaceFile.workspace_id == workspace_id)
        .order_by(WorkspaceFile.created_at.desc())
        .all()
    )


def delete_file(db: Session, workspace_id: str, file_id: str) -> bool:
    """
    Delete file from MinIO and remove the DB record.
    """
    # Retrieve file record
    ws_file = (
        db.query(WorkspaceFile)
        .filter(
            WorkspaceFile.id == file_id,
            WorkspaceFile.workspace_id == workspace_id,
        )
        .first()
    )

    if not ws_file:
        raise HTTPException(status_code=404, detail="File not found")

    # Delete from MinIO
    try:
        minio_delete_file(ws_file.object_path)
        log.info(f"MinIO object deleted: {ws_file.object_path}")
    except Exception as e:
        log.error(f"Failed to delete file from MinIO: {e}")
        raise HTTPException(
            status_code=500,
            detail="Failed to delete file from storage",
        )

    # Delete DB record
    db.delete(ws_file)
    db.commit()

    log.info(f"Workspace file deleted: {file_id}")

    return True


def get_workspace_file(db: Session, workspace_id: str, file_id: str) -> WorkspaceFile:
    ws_file = (
        db.query(WorkspaceFile)
        .filter(
            WorkspaceFile.id == file_id,
            WorkspaceFile.workspace_id == workspace_id,
        )
        .first()
    )
    if not ws_file:
        raise HTTPException(status_code=404, detail="File not found")
    return ws_file


def load_workspace_file_content(ws_file: WorkspaceFile) -> bytes:
    """
    Load the file content from MinIO as raw bytes.
    """
    return file_handler.load_file(ws_file.object_path)
