#ai\src\agents\bank_chat\tools\email_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from ai.src.agents.bank_chat.services.graph_mail_service import send_email_graph





class EmailInput(BaseModel):
    to: str = Field(..., description="Recipient email address")
    subject: str = Field(..., description="Email subject")
    body: str = Field(..., description="Email body content")


def email_sender(to: str, subject: str, body: str):
    print("\n📧 [EMAIL TOOL] Sending via Microsoft Graph…")
    return send_email_graph(to=to, subject=subject, body=body)


email_tool = StructuredTool(
    name="send_email",
    description="Send an internal bank email using Microsoft Graph.",
    func=email_sender,
    args_schema=EmailInput,
)
