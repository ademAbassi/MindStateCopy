# ai/src/routes/profile.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
#from ...main import get_db

router = APIRouter(prefix="/profile", tags=["Profile"])

class Profile(BaseModel):
    user_id: str
    display_name: str | None = None
    locale: str | None = "en"
    notifications_enabled: bool = True
    default_workspace_id: str | None = None
    default_agent_id: str | None = None
    default_model: str | None = None

@router.get("/{user_id}")
def get_profile(user_id: str): # , db: Session = Depends(get_db)):
    # TODO: fetch from DB
    return {"user_id": user_id, "display_name":"User", "locale":"en"}

@router.put("/{user_id}")
def update_profile(user_id: str, prof: Profile): # , db: Session = Depends(get_db)):
    # TODO: persist
    return {"ok": True, "profile": prof.dict()}
