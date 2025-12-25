from fastapi import APIRouter, Depends
from pydantic import BaseModel, HttpUrl
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import WebhookSubscription

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class WebhookIn(BaseModel):
    user_id: str
    url: HttpUrl
    events: list[str] = ["message.created", "usage.threshold"]


@router.post("/webhook")
def save_webhook(payload: WebhookIn, db: Session = Depends(get_db)):
    record = WebhookSubscription(
        user_id=payload.user_id,
        url=str(payload.url),
        events=payload.events,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "ok": True,
        "webhook": {
            "id": record.id,
            "user_id": record.user_id,
            "url": record.url,
            "events": record.events,
        },
    }