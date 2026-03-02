# ai/src/agents/finance_agent_2/tools/email_tool.py
"""
Email tool for sending emails via Microsoft Graph API.
"""
from typing import Optional, List
from langchain_core.tools import tool

from ..config import (
    MICROSOFT_TENANT_ID,
    MICROSOFT_CLIENT_ID,
    MICROSOFT_CLIENT_SECRET,
    SENDER_EMAIL
)
from ..utils.logger import log
from ..services.graph_mail_service import send_email_graph
from .finance_tool import get_current_conversation
from .report_tool import get_report

@tool
def send_email(
    to: str,
    subject: str,
    body: str,
    cc: Optional[List[str]] = None,
    bcc: Optional[List[str]] = None,
    attach_latest_report: bool = False
) -> str:
    """
    Send an email using Microsoft Graph API.
    
    CRITICAL INSTRUCTION: If the user asks you to send an email but does not specify ALL required fields (the recipient [to], the subject [subject], AND the content [body]), DO NOT guess or generate them yourself. You MUST ask the user to provide the missing information before calling this tool.
    
    If the user asks to email the report or PDF, set `attach_latest_report=True`.
    
    Args:
        to: Recipient email address
        subject: Email subject
        body: Email body (plain text or HTML)
        cc: Optional list of CC recipients
        bcc: Optional list of BCC recipients
        attach_latest_report: If True, attaches the most recently generated PDF report
        
    Returns:
        Success or error message
    """
    log.info(f"[EMAIL_TOOL] Sending email to: {to}, Subject: {subject}")
    
    # Validate configuration
    if not all([MICROSOFT_TENANT_ID, MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, SENDER_EMAIL]):
        return "Error: Microsoft Graph API not configured. Please set the required environment variables."
    
    try:
        if cc:
            log.info(f"[EMAIL_TOOL] CC: {', '.join(cc)}")
        attachment_path = None
        if attach_latest_report:
            conv_id = get_current_conversation()
            if conv_id:
                report_info = get_report(conv_id)
                if report_info and "local_path" in report_info:
                    attachment_path = report_info["local_path"]
                    log.info(f"[EMAIL_TOOL] Attaching report from {attachment_path}")
                else:
                    return "Error: Could not find a generated report to attach. Ensure you generate the report first before sending the email."
            else:
                return "Error: No active conversation."
                
        result = send_email_graph(
            to=to,
            subject=subject,
            body=body,
            cc=cc,
            bcc=bcc,
            attachment_path=attachment_path
        )
        
        log.info(f"[EMAIL_TOOL] send_email_graph result: {result}")
        
        if isinstance(result, dict):
            if result.get("status") == "success":
                return f"Email sent successfully to {to}"
            else:
                return f"Failed to send email: {result.get('message', 'Unknown error')}"
        return f"Email sent successfully to {to}"
        
    except Exception as e:
        log.error(f"[EMAIL_TOOL] Failed to send email: {str(e)}")
        return f"Failed to send email: {str(e)}"

# Export the tool
email_tool = send_email
