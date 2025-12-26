# ai/src/generic_agents/api/routes/files_v2.py
from fastapi import UploadFile, File, APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
import io
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.api.schema.files import WorkspaceFileBase, WorkspaceFileListResponse
from ai.src.platform_core.services.workspace_file_service import (
    upload_file_to_workspace,
    get_workspace_file,
    load_workspace_file_content,
    list_files,
    delete_file
)
from ai.src.generic_agents.services import file_service
from ai.src.generic_agents.utils.logger import log

router = APIRouter(prefix="/workspaces", tags=["Workspaces V2"])


@router.post("/{workspace_id}/files/v2", response_model=WorkspaceFileBase)
async def upload_workspace_file_v2(
    workspace_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    V2: Upload file to workspace with OpenAI integration and vector store sync.
    
    Flow:
    1. Upload to MinIO (workspace storage)
    2. Upload to OpenAI (for file search)
    3. Add to workspace vector store
    4. Track openai_file_id in database
    """
    try:
        log.info(f"[FILES_V2] Uploading file to workspace {workspace_id}: {file.filename}")
        
        # Step 1: Upload to MinIO workspace storage
        ws_file = upload_file_to_workspace(
            db=db,
            workspace_id=workspace_id,
            file=file,
            uploaded_by=None,
        )
        log.info(f"[FILES_V2] File uploaded to MinIO - ID: {ws_file.id}")
        
        # Step 2: Upload to OpenAI
        # Read file content to memory for OpenAI upload
        await file.seek(0)  # Reset file pointer
        file_content = await file.read()
        
        openai_file_id = file_service.upload_file_bytes_to_openai(
            file_bytes=file_content,
            filename=file.filename
        )
        log.info(f"[FILES_V2] File uploaded to OpenAI - ID: {openai_file_id}")
        
        # Step 3: Add to workspace vector store
        file_service.add_file_to_workspace_vector_store(
            workspace_id=workspace_id,
            openai_file_id=openai_file_id,
            db=db
        )
        log.info(f"[FILES_V2] File synced to workspace vector store")
        
        # Step 4: Update workspace file record with openai_file_id
        ws_file.openai_file_id = openai_file_id
        db.commit()
        db.refresh(ws_file)
        
        log.info(f"[FILES_V2] Upload complete - File: {ws_file.id}, OpenAI: {openai_file_id}")
        return ws_file
        
    except Exception as e:
        log.info(f"[FILES_V2] Upload failed: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"File upload failed: {str(e)}")


@router.get("/{workspace_id}/files/v2", response_model=WorkspaceFileListResponse)
def list_workspace_files_v2(workspace_id: str, db: Session = Depends(get_db)):
    """V2: List workspace files (same as v1, for consistency)"""
    files = list_files(db, workspace_id)
    return {
        "files": files,
        "count": len(files),
    }


@router.delete("/{workspace_id}/files/v2/{file_id}", status_code=204)
def delete_workspace_file_v2(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    """
    V2: Delete workspace file with proper cleanup.
    
    Removes file from:
    1. Workspace vector store (if exists)
    2. OpenAI files (if openai_file_id exists)
    3. MinIO storage
    4. Database record
    """
    try:
        # Get file record and workspace to check vector store
        ws_file = get_workspace_file(db, workspace_id, file_id)
        
        # Remove from vector store if file was uploaded to OpenAI
        if ws_file.openai_file_id:
            # Get workspace vector store
            vector_store_id = file_service.get_workspace_vector_store(workspace_id, db)
            
            if vector_store_id:
                log.info(f"[FILES_V2] Removing file from vector store: {vector_store_id}")
                file_service.remove_file_from_vector_store(
                    vector_store_id=vector_store_id,
                    file_id=ws_file.openai_file_id
                )
            
            # Delete from OpenAI
            log.info(f"[FILES_V2] Deleting OpenAI file: {ws_file.openai_file_id}")
            try:
                file_service.delete_file(ws_file.openai_file_id)
            except Exception as e:
                log.info(f"[FILES_V2] OpenAI file deletion warning: {str(e)}")
                # Continue even if OpenAI deletion fails
        
        # Delete from workspace (MinIO + DB)
        delete_file(db=db, workspace_id=workspace_id, file_id=file_id)
        
        log.info(f"[FILES_V2] File deleted successfully: {file_id}")
        return
        
    except Exception as e:
        log.info(f"[FILES_V2] Delete failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"File deletion failed: {str(e)}")


@router.get("/{workspace_id}/files/v2/{file_id}/download")
def download_workspace_file_v2(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    """V2: Download workspace file (same as v1)"""
    ws_file = get_workspace_file(db, workspace_id, file_id)
    content = load_workspace_file_content(ws_file)

    media_type = ws_file.content_type or "application/octet-stream"

    return StreamingResponse(
        io.BytesIO(content),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{ws_file.filename}"'},
    )
