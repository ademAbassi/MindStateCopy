# ai/src/routes/notifications.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

router = APIRouter(prefix="/notifications", tags=["Notifications"])

class WebhookIn(BaseModel):
    user_id: str
    url: str
    events: list[str] = ["message.created", "usage.threshold"]

@router.post("/webhook")
def save_webhook(payload: WebhookIn): # , db: Session = Depends(get_db)):
    # TODO: persist
    return {"ok": True, "webhook": payload.dict()}
