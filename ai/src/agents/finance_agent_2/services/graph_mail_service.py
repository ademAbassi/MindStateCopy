# ai/src/agents/finance_agent_2/services/graph_mail_service.py
import requests
import json
import base64
import os
from ..config import (
    MICROSOFT_TENANT_ID,
    MICROSOFT_CLIENT_ID,
    MICROSOFT_CLIENT_SECRET,
    SENDER_EMAIL,
)
from ..utils.logger import log


def get_graph_token():
    """
    Get an OAuth2 access token for Microsoft Graph using client credentials.
    """
    log.info("[GRAPH_MAIL] Requesting access token from Microsoft Graph")
    url = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"

    data = {
        "client_id": MICROSOFT_CLIENT_ID,
        "client_secret": MICROSOFT_CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }

    response = requests.post(url, data=data)

    if response.status_code >= 400:
        log.info(f"[GRAPH_MAIL] Token error: {response.text}")

    response.raise_for_status()
    log.info("[GRAPH_MAIL] Successfully obtained access token")
    return response.json()["access_token"]


def send_email_graph(to: str, subject: str, body: str, cc=None, bcc=None, attachment_path=None):
    """
    Send an email using Microsoft Graph as SENDER_EMAIL.
    Supports To, CC, BCC, and optionally one file attachment.

    https://learn.microsoft.com/en-us/graph/api/resources/message
    """
    log.info(f"[GRAPH_MAIL] Sending email to: {to}, subject: {subject[:30]}...")
    # Get access token
    try:
        access_token = get_graph_token()
    except requests.HTTPError as e:
        error_msg = f"Failed to get access token: {e.response.status_code} - {e.response.text}"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}
    except Exception as e:
        error_msg = f"Unexpected error getting token: {str(e)}"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}

    url = f"https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail"

    # Base message structure
    message = {
        "subject": subject,
        "body": {
            "contentType": "Text",
            "content": body,
        },
        "toRecipients": [
            {"emailAddress": {"address": to}}
        ]
    }

    # Add CC recipients if provided
    if cc:
        message["ccRecipients"] = [
            {"emailAddress": {"address": addr}} for addr in cc
        ]

    # Add BCC recipients if provided
    if bcc:
        message["bccRecipients"] = [
            {"emailAddress": {"address": addr}} for addr in bcc
        ]

    # Add attachment if provided
    if attachment_path and os.path.exists(attachment_path):
        try:
            with open(attachment_path, "rb") as f:
                content_bytes = base64.b64encode(f.read()).decode("utf-8")
                
            filename = os.path.basename(attachment_path)
            message["attachments"] = [
                {
                    "@odata.type": "#microsoft.graph.fileAttachment",
                    "name": filename,
                    "contentType": "application/pdf" if filename.lower().endswith('.pdf') else "application/octet-stream",
                    "contentBytes": content_bytes
                }
            ]
            log.info(f"[GRAPH_MAIL] Attached file: {filename}")
        except Exception as e:
            log.error(f"[GRAPH_MAIL] Error processing attachment {attachment_path}: {e}")

    payload = {"message": message}

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    # Send request with timeout and error handling
    try:
        response = requests.post(
            url,
            headers=headers,
            data=json.dumps(payload),
            timeout=30
        )
    except requests.Timeout:
        error_msg = "Request timed out after 30 seconds"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.ConnectionError as e:
        error_msg = f"Network connection error: {str(e)}"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.RequestException as e:
        error_msg = f"Request failed: {str(e)}"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}

    # Response handling
    if response.status_code in (200, 202):
        log.info(f"[GRAPH_MAIL] Email sent successfully to: {to}")
        return {
            "status": "success",
            "sent_to": to,
            "subject": subject,
            "note": "Email accepted for processing"
        }

    elif response.status_code == 401:
        error_msg = "Unauthorized - Check access token"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg, "code": 401}

    elif response.status_code == 403:
        error_msg = "Forbidden - Missing Mail.Send permission or admin consent"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg, "code": 403}

    elif response.status_code == 429:
        error_msg = "Throttled - Too many requests"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {
            "status": "error",
            "message": error_msg,
            "code": 429,
            "retry_after": response.headers.get("Retry-After")
        }

    else:
        error_msg = f"Graph API error {response.status_code}: {response.text}"
        log.info(f"[GRAPH_MAIL] {error_msg}")
        return {
            "status": "error",
            "code": response.status_code,
            "response": response.text,
            "message": error_msg
        }
