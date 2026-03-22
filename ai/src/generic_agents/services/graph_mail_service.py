import os
import json
import base64
import requests
from pathlib import Path
from dotenv import load_dotenv
import markdown

from ..utils.logger import log
from ..utils.chart_renderer import process_body_charts

load_dotenv()

MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")

# Path to the signature template
_TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"

# Inline CSS for email tables (email clients ignore <style> blocks)
_TABLE_CSS = (
    'style="border-collapse:collapse;width:100%;margin:12px 0;'
    'font-family:Arial,sans-serif;font-size:13px;"'
)
_TH_CSS = (
    'style="border:1px solid #ddd;padding:8px 12px;background:#f5f5f5;'
    'text-align:left;font-weight:bold;color:#333;"'
)
_TD_CSS = 'style="border:1px solid #ddd;padding:8px 12px;color:#444;"'


def _inject_table_styles(html: str) -> str:
    """Add inline styles to table elements for email compatibility."""
    html = html.replace("<table>", f"<table {_TABLE_CSS}>")
    html = html.replace("<th>", f"<th {_TH_CSS}>")
    html = html.replace("<td>", f"<td {_TD_CSS}>")
    return html


def _build_html_body(body: str, sender_info: dict | None = None) -> str:
    """
    Convert markdown body to HTML and append the email signature.
    Injects sender_info into signature placeholders if available.
    """
    # Convert markdown → HTML (tables, bold, headers, lists, hr, etc.)
    body_html = markdown.markdown(body, extensions=["tables", "nl2br"])

    # Inject inline styles for tables
    body_html = _inject_table_styles(body_html)

    # Load signature template
    sig_path = _TEMPLATES_DIR / "email_signature.html"
    try:
        signature_html = sig_path.read_text(encoding="utf-8")
    except FileNotFoundError:
        log.info("[GRAPH_MAIL] Signature template not found, sending without signature")
        signature_html = ""

    # Inject dynamic user info into signature
    if sender_info and signature_html:
        name = f"{sender_info.get('first_name', '')} {sender_info.get('last_name', '')}".strip()
        name = name or "MindState AI Team"
        signature_html = signature_html.replace("{{SENDER_NAME}}", name)
        
        job_title = sender_info.get("job_title") or ""
        if not job_title:
            job_title = "MindState AI"
        signature_html = signature_html.replace("{{SENDER_ROLE}}", job_title)
        
        email = sender_info.get("email")
        signature_html = signature_html.replace("{{SENDER_EMAIL}}", email)
        
        phone = sender_info.get("phone")
        if phone:
            phone_row = f"""
        <tr>
          <td style="font-size: 13px; color: #333333; padding-bottom: 6px;">
            <span style="font-weight:600;color:#555;">T&eacute;l:</span>&nbsp;&nbsp;{phone}
          </td>
        </tr>"""
            signature_html = signature_html.replace("{{SENDER_PHONE_ROW}}", phone_row)
        else:
            signature_html = signature_html.replace("{{SENDER_PHONE_ROW}}", "")

    # Combine body + separator + signature
    return f"""
        <div style="font-family:Arial,sans-serif;font-size:14px;color:#333;">
        {body_html}
        <br>
        <hr style="border:none;border-top:1px solid #e0e0e0;margin:20px 0;">
        {signature_html}
        </div>
        """.strip()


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


def send_email_graph(to: str, subject: str, body: str, cc=None, bcc=None, sender_email: str = None, sender_info: dict | None = None):
    """
    Send an email using Microsoft Graph.
    Uses sender_email to determine whose mailbox to send from.
    Supports To, CC and BCC as documented in Microsoft Graph API.

    https://learn.microsoft.com/en-us/graph/api/resources/message
    """
    if not sender_email:
        error_msg = "No sender email provided — cannot send email without a resolved user email."
        log.warning(f"[GRAPH_MAIL] {error_msg}")
        return {"status": "error", "message": error_msg}

    log.info(f"[GRAPH_MAIL] Sending email from: {sender_email}, to: {to}, subject: {subject[:30]}...")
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

    url = f"https://graph.microsoft.com/v1.0/users/{sender_email}/sendMail"

    # Process chart JSON blocks into rendered images
    processed_body, chart_attachments = process_body_charts(body)

    # Base message structure
    message = {
        "subject": subject,
        "body": {
            "contentType": "HTML",
            "content": _build_html_body(processed_body, sender_info),
        },
        "toRecipients": [
            {"emailAddress": {"address": to}}
        ]
    }

    # Inline attachments (logo + charts)
    inline_attachments = []

    # Attach logo as inline CID attachment
    logo_path = _TEMPLATES_DIR / "logo_mindstate.png"
    try:
        logo_b64 = base64.b64encode(logo_path.read_bytes()).decode("utf-8")
        inline_attachments.append({
            "@odata.type": "#microsoft.graph.fileAttachment",
            "name": "logo_mindstate.png",
            "contentType": "image/png",
            "contentBytes": logo_b64,
            "contentId": "logo_mindstate",
            "isInline": True
        })
    except FileNotFoundError:
        log.info("[GRAPH_MAIL] Logo file not found, skipping inline attachment")

    # Attach rendered chart images
    for chart in chart_attachments:
        chart_b64 = base64.b64encode(chart["bytes"]).decode("utf-8")
        inline_attachments.append({
            "@odata.type": "#microsoft.graph.fileAttachment",
            "name": f"{chart['id']}.png",
            "contentType": "image/png",
            "contentBytes": chart_b64,
            "contentId": chart["id"],
            "isInline": True
        })

    if inline_attachments:
        message["attachments"] = inline_attachments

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
