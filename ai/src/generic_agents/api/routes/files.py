# ai/src/generic_agents/api/routes/files.py
from fastapi import UploadFile, File, APIRouter, Depends
from fastapi.responses import StreamingResponse
import io
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.api.schema.files import WorkspaceFileBase, WorkspaceFileListResponse
from ai.src.platform_core.services.workspace_file_service import (get_workspace_file, load_workspace_file_content,
                                                                  upload_file_to_workspace, list_files, delete_file)


router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.post("/{workspace_id}/files", response_model=WorkspaceFileBase)
def upload_workspace_file(workspace_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    return upload_file_to_workspace(
        db=db,
        workspace_id=workspace_id,
        file=file,
        uploaded_by=None,
    )


@router.get("/{workspace_id}/files", response_model=WorkspaceFileListResponse)
def list_workspace_files(workspace_id: str, db: Session = Depends(get_db)):
    files = list_files(db, workspace_id)
    return {
        "files": files,
        "count": len(files),
    }


@router.delete("/{workspace_id}/files/{file_id}", status_code=204)
def delete_workspace_file(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    delete_file(
        db=db,
        workspace_id=workspace_id,
        file_id=file_id,
    )
    return


@router.get("/{workspace_id}/files/{file_id}/download")
def download_workspace_file(workspace_id: str, file_id: str, db: Session = Depends(get_db)):
    ws_file = get_workspace_file(db, workspace_id, file_id)
    content = load_workspace_file_content(ws_file)

    media_type = ws_file.content_type or "application/octet-stream"

    return StreamingResponse(
        io.BytesIO(content),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{ws_file.filename}"'},
    )
