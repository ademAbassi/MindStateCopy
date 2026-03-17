# ai/src/agents/bank_chat/tools/email_tool.py
import contextvars
from typing import Optional, List
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from ai.src.agents.bank_chat.services.graph_mail_service import send_email_graph
from ai.src.agents.bank_chat.utils.logger import log


# Context variable to hold the sender email for the current request
_sender_email_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "_sender_email", default=None
)


def set_sender_email(email: str | None):
    """Set the sender email for the current request context."""
    _sender_email_var.set(email)
    log.info(f"[EMAIL_TOOL] Sender email set to: {email}")


def get_sender_email() -> str | None:
    """Get the sender email from the current request context."""
    return _sender_email_var.get()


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


def email_sender(to: str, subject: str, body: str, cc: Optional[List[str]] = None, bcc: Optional[List[str]] = None):
    sender = get_sender_email()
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
    )

    return result


email_tool = StructuredTool(
    name="send_email",
    description=(
        "Send an internal bank email using Microsoft Graph. "
        "Supports To, CC, and BCC recipients."
    ),
    func=email_sender,
    args_schema=EmailInput,
)
