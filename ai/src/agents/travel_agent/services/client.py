from sqlalchemy.orm import Session
from sqlalchemy import select
from ..db.models import Client
from ..api.schemas.client import ClientCreate


def list_clients(
    db: Session,
    user_id: str | None = None,
):
    stmt = select(Client)
    if user_id:
        stmt = stmt.where(Client.user_id == user_id)

    result = db.execute(stmt)
    return result.scalars().all()


def create_client(
    db: Session,
    payload: ClientCreate,
    user_id: str | None = None,
):
    client = Client(
        **payload.model_dump(),
        user_id=user_id,
    )
    db.add(client)
    db.commit()
    db.refresh(client)
    return client
