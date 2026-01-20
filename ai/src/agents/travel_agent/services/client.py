from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy import select
from ..db.models import Client
from ..api.schemas.client import ClientCreate, ClientUpdate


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
    payload: ClientCreate
):
    client = Client(
        **payload.model_dump()
    )
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


def update_client(db: Session, client_id: UUID, payload: ClientUpdate):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if not db_client:
        return None

    # Update only the fields provided in the request
    update_data = payload.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_client, key, value)

    db.commit()
    db.refresh(db_client)
    return db_client


def delete_client(db: Session, client_id: UUID):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if db_client:
        db.delete(db_client)
        db.commit()
        return True
    return False

