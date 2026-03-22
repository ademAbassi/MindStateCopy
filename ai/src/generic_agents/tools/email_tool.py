# ai/src/generic_agents/tools/email_tool.py
import contextvars
from typing import Optional, List, Dict, Any
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..services.graph_mail_service import send_email_graph
from ..utils.logger import log


# Context variables to hold sender info for the current request
_sender_email_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "_sender_email", default=None
)
_sender_info_var: contextvars.ContextVar[Dict[str, Any] | None] = contextvars.ContextVar(
    "_sender_info", default=None
)


def set_sender_context(email: str | None, info: Dict[str, Any] | None = None):
    """Set the sender context (email and info) for the current request."""
    _sender_email_var.set(email)
    _sender_info_var.set(info)
    log.info(f"[EMAIL_TOOL] Sender context set to: email={email}, info={info}")


def get_sender_email() -> str | None:
    return _sender_email_var.get()


def get_sender_info() -> Dict[str, Any] | None:
    return _sender_info_var.get()


class EmailInput(BaseModel):
    to: str = Field(..., description="Recipient email address")
    subject: str = Field(..., description="Email subject")
    body: str = Field(..., description="Email body content")

    cc: Optional[List[str]] = Field(
        default=None,
        description="Optional list of CC recipients"
    )

    bcc: Optional[List[str]] = Field(
        default=None,
        description="Optional list of BCC recipients"
    )


def _auto_save_contact(user_id: str, email: str):
    """Auto-save recipient as a contact (fire-and-forget)."""
    try:
        from ai.src.data.db import SessionLocal
        from ai.src.platform_core.db.models import EmailContact
        from datetime import datetime

        db = SessionLocal()
        try:
            existing = (
                db.query(EmailContact)
                .filter(EmailContact.user_id == user_id, EmailContact.email == email)
                .first()
            )
            if existing:
                existing.usage_count = (existing.usage_count or 0) + 1
                existing.last_used_at = datetime.utcnow()
            else:
                db.add(EmailContact(
                    user_id=user_id,
                    email=email,
                    usage_count=1,
                    last_used_at=datetime.utcnow(),
                ))
            db.commit()
            log.info(f"[EMAIL_TOOL] Auto-saved contact: {email}")
        finally:
            db.close()
    except Exception as e:
        log.warning(f"[EMAIL_TOOL] Failed to auto-save contact {email}: {e}")


def email_sender(to: str, subject: str, body: str, cc: Optional[List[str]] = None, bcc: Optional[List[str]] = None):
    sender = get_sender_email()
    sender_info = get_sender_info()
    log.info(f"[EMAIL_TOOL] Sending email via Microsoft Graph to: {to}, from: {sender or 'SENDER_EMAIL (default)'}")

    if cc:
        log.info(f"[EMAIL_TOOL] CC: {', '.join(cc)}")
    if bcc:
        log.info(f"[EMAIL_TOOL] BCC: {', '.join(bcc)}")

    result = send_email_graph(
        to=to,
        subject=subject,
        body=body,
        cc=cc,
        bcc=bcc,
        sender_email=sender,
        sender_info=sender_info,
    )

    # Auto-save recipients as contacts
    if result.get("status") == "success" and sender_info:
        user_id = sender_info.get("user_id", "")
        if user_id:
            _auto_save_contact(user_id, to)
            for addr in (cc or []):
                _auto_save_contact(user_id, addr)
            for addr in (bcc or []):
                _auto_save_contact(user_id, addr)

    return result


email_tool = StructuredTool(
    name="send_email",
    description=(
        "Send an email using Microsoft Graph. "
        "Supports To, CC, and BCC recipients."
    ),
    func=email_sender,
    args_schema=EmailInput,
)
