# ai/src/generic_agents/services/workspace_service.py
from datetime import datetime
from uuid import uuid4
from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import Workspace


def ensure_workspace(
    db: Session,
    workspace_id: str | None,
    user_id: str,
    message: str
) -> Workspace:
    """ Ensure a workspace exists, creating it if necessary """
    workspace = None
    
    if workspace_id:
        workspace = db.get(Workspace, workspace_id)
    
    if not workspace:
        # Auto-create a workspace for this user
        new_workspace_id = str(uuid4())
        workspace = Workspace(
            id=new_workspace_id,
            name=f"Workspace {datetime.utcnow().strftime('%Y-%m-%d %H:%M')}",
            description=f"Auto-created from first message: {message[:60]}",
            user_id=user_id,
        )
        db.add(workspace)
        db.flush()  # get workspace.id from DB
        print(f"[CHAT] Auto-created workspace {workspace.id} for user {user_id}")
    
    return workspace
