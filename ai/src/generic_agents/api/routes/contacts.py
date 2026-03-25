from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import EmailContact
from ...api.schema.contacts import ContactCreate, ContactUpdate, ContactOut

router = APIRouter(prefix="/contacts", tags=["Email Contacts"])


# ─── LIST / SEARCH ────────────────────────────────────────

@router.get("/user/{user_id}")
def list_contacts(
    user_id: str,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(EmailContact).filter(EmailContact.user_id == user_id)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            (EmailContact.name.ilike(pattern))
            | (EmailContact.email.ilike(pattern))
            | (EmailContact.company.ilike(pattern))
        )
    contacts = query.order_by(
        EmailContact.usage_count.desc(),
        EmailContact.last_used_at.desc().nullslast(),
    ).all()
    return {"contacts": [_contact_to_dict(c) for c in contacts]}


# ─── CREATE ───────────────────────────────────────────────

@router.post("/", response_model=ContactOut)
def create_contact(payload: ContactCreate, db: Session = Depends(get_db)):
    # Check for duplicate
    existing = (
        db.query(EmailContact)
        .filter(EmailContact.user_id == payload.user_id, EmailContact.email == payload.email)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Contact with this email already exists")

    contact = EmailContact(
        user_id=payload.user_id,
        name=payload.name,
        email=payload.email,
        company=payload.company,
        label=payload.label,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


# ─── UPDATE ───────────────────────────────────────────────

@router.put("/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, payload: ContactUpdate, db: Session = Depends(get_db)):
    contact = db.get(EmailContact, contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(contact, field, value)
    db.commit()
    db.refresh(contact)
    return contact


# ─── DELETE ───────────────────────────────────────────────

@router.delete("/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db)):
    contact = db.get(EmailContact, contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    db.delete(contact)
    db.commit()
    return {"ok": True}


# ─── UPSERT (used by auto-save on email send) ────────────

@router.post("/upsert")
def upsert_contact(payload: ContactCreate, db: Session = Depends(get_db)):
    """Create contact if not exists, or increment usage_count if it does."""
    existing = (
        db.query(EmailContact)
        .filter(EmailContact.user_id == payload.user_id, EmailContact.email == payload.email)
        .first()
    )
    if existing:
        existing.usage_count = (existing.usage_count or 0) + 1
        existing.last_used_at = datetime.utcnow()
        if payload.name and not existing.name:
            existing.name = payload.name
        db.commit()
        db.refresh(existing)
        return _contact_to_dict(existing)

    contact = EmailContact(
        user_id=payload.user_id,
        name=payload.name,
        email=payload.email,
        company=payload.company,
        label=payload.label,
        usage_count=1,
        last_used_at=datetime.utcnow(),
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return _contact_to_dict(contact)


# ─── HELPERS ──────────────────────────────────────────────

def _contact_to_dict(c: EmailContact) -> dict:
    return {
        "id": c.id,
        "user_id": c.user_id,
        "name": c.name,
        "email": c.email,
        "company": c.company,
        "label": c.label,
        "usage_count": c.usage_count,
        "last_used_at": c.last_used_at,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }
