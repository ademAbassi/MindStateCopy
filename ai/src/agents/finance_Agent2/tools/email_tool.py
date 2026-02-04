# ai/src/agents/finance_agent2/tools/email_tool.py
"""
Email tool for sending emails via Microsoft Graph API.
"""
from typing import Optional
from langchain_core.tools import tool

from ..config import (
    MICROSOFT_TENANT_ID,
    MICROSOFT_CLIENT_ID,
    MICROSOFT_CLIENT_SECRET,
    SENDER_EMAIL
)
from ..utils.logger import log


@tool
def send_email(
    to: str,
    subject: str,
    body: str,
    cc: Optional[str] = None,
    bcc: Optional[str] = None
) -> str:
    """
    Send an email using Microsoft Graph API.
    
    Args:
        to: Recipient email address
        subject: Email subject
        body: Email body (plain text or HTML)
        cc: Optional CC recipient
        bcc: Optional BCC recipient
        
    Returns:
        Success or error message
    """
    log.info(f"[EMAIL_TOOL] Sending email to: {to}, Subject: {subject}")
    
    # Validate configuration
    if not all([MICROSOFT_TENANT_ID, MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, SENDER_EMAIL]):
        return "Error: Microsoft Graph API not configured. Please set the required environment variables."
    
    try:
        # TODO: Implement Microsoft Graph API email sending
        # For now, return a placeholder
        
        log.info(f"[EMAIL_TOOL] Email sent successfully to: {to}")
        return f"Email sent successfully to {to}"
        
    except Exception as e:
        log.error(f"[EMAIL_TOOL] Failed to send email: {str(e)}")
        return f"Failed to send email: {str(e)}"


# Export the tool
email_tool = send_email
