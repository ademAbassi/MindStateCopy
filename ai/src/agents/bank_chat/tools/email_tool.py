from typing import Optional, List
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from ai.src.agents.bank_chat.services.graph_mail_service import send_email_graph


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
    print("\n📧 [EMAIL TOOL] Sending via Microsoft Graph…")

    info_msg = f"To: {to}"
    if cc:
        info_msg += f" | CC: {', '.join(cc)}"
    if bcc:
        info_msg += f" | BCC: {', '.join(bcc)}"
    print(info_msg)

    result = send_email_graph(
        to=to,
        subject=subject,
        body=body,
        cc=cc,
        bcc=bcc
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
