"""Microsoft Graph mail sender for amennet.

Uses application permissions (client credentials grant) to send mail from a
shared mailbox (default: dev@mindstate.tech).

This is intentionally self-contained — it does NOT import the generic_agents
graph_mail_service so amennet can be deployed without that package.

Environment variables required (all already present in the platform's .env):
- MICROSOFT_TENANT_ID
- MICROSOFT_CLIENT_ID
- MICROSOFT_CLIENT_SECRET
- AMENNET_SENDER_EMAIL  (optional, defaults to "dev@mindstate.tech")

The Azure AD app must have the **Mail.Send** application permission granted
with admin consent.
"""
from __future__ import annotations

import base64
import json
import logging
import os
from typing import TypedDict

import requests

log = logging.getLogger("amennet.mail")

# These are read at call time (not import time) so tests can monkeypatch env.
DEFAULT_SENDER = "dev@mindstate.tech"

GRAPH_TOKEN_URL_TPL = "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
GRAPH_SENDMAIL_URL_TPL = "https://graph.microsoft.com/v1.0/users/{sender}/sendMail"


class Attachment(TypedDict):
    """In-memory file attachment for the Graph sendMail payload."""
    filename: str
    content_bytes: bytes
    content_type: str  # e.g. "application/pdf", "text/csv"


class MailResult(TypedDict, total=False):
    status: str  # "success" | "error"
    sent_to: str
    sender: str
    subject: str
    message: str
    code: int


def _sender_email() -> str:
    return os.getenv("AMENNET_SENDER_EMAIL") or DEFAULT_SENDER


def get_graph_token() -> str:
    """Fetch a Graph access token via client credentials.

    Raises:
        RuntimeError: if any of the required Microsoft env vars are missing.
        requests.HTTPError: on a non-2xx response from the token endpoint.
    """
    tenant = os.getenv("MICROSOFT_TENANT_ID")
    client_id = os.getenv("MICROSOFT_CLIENT_ID")
    client_secret = os.getenv("MICROSOFT_CLIENT_SECRET")
    if not (tenant and client_id and client_secret):
        raise RuntimeError(
            "MICROSOFT_TENANT_ID / MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET "
            "must be set to send email."
        )

    url = GRAPH_TOKEN_URL_TPL.format(tenant=tenant)
    data = {
        "client_id": client_id,
        "client_secret": client_secret,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }
    log.info("[amennet.mail] requesting Graph access token")
    r = requests.post(url, data=data, timeout=15)
    if r.status_code >= 400:
        log.warning("[amennet.mail] token error %s: %s", r.status_code, r.text[:200])
    r.raise_for_status()
    return r.json()["access_token"]


def _build_html(body_text: str) -> str:
    """Wrap a plain-text or HTML-fragment body in an Amen Bank-styled shell."""
    safe = body_text.strip()
    # Detect if caller already passed HTML (very rough heuristic).
    looks_html = "<" in safe and ">" in safe
    inner = safe if looks_html else _text_to_html(safe)
    return f"""\
<!doctype html>
<html lang="fr">
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f4f6f8;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.06);">
        <tr>
          <td style="background:#03943F;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold;">
            Amen Bank — Espace client
          </td>
        </tr>
        <tr>
          <td style="padding:24px;font-size:14px;line-height:1.6;color:#1f2937;">
            {inner}
            <p style="margin-top:24px;color:#64748b;font-size:12px;">
              Cet e-mail a été envoyé à votre demande depuis votre Espace client Amen Bank.<br/>
              Les pièces jointes contiennent vos documents bancaires officiels.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#0d3b1f;padding:14px 24px;color:#cbd5e1;font-size:11px;text-align:center;">
            AMEN BANK SA · Avenue Mohamed V · 1002 Tunis-Belvédère · 71 148 000<br/>
            <span style="opacity:.75;">© Amen Bank — Tous droits réservés</span>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _text_to_html(text: str) -> str:
    # Minimal escaping + paragraphify on blank lines.
    esc = (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )
    paragraphs = [p.strip() for p in esc.split("\n\n") if p.strip()]
    return "\n".join(f"<p style=\"margin:0 0 12px;\">{p.replace(chr(10), '<br/>')}</p>" for p in paragraphs)


def send_email_with_attachments(
    *,
    to: str,
    subject: str,
    body: str,
    attachments: list[Attachment] | None = None,
    cc: list[str] | None = None,
) -> MailResult:
    """Send an email via Microsoft Graph with optional in-memory attachments.

    Args:
        to: recipient address.
        subject: email subject.
        body: plain text or HTML body.
        attachments: list of in-memory attachments (max ~3 MB total — Graph
            limit for inline payloads is 4 MB).
        cc: optional CC recipients.

    Returns:
        MailResult with status="success" on 200/202, status="error" otherwise.
        Never raises — errors are returned as structured results so the LLM
        can surface them gracefully to the user.
    """
    if not to or "@" not in to:
        return {"status": "error", "message": f"Adresse e-mail destinataire invalide: {to!r}"}

    sender = _sender_email()
    log.info("[amennet.mail] sending from=%s to=%s subject=%r", sender, to, subject[:50])

    try:
        token = get_graph_token()
    except RuntimeError as e:
        return {"status": "error", "message": str(e)}
    except requests.HTTPError as e:
        return {
            "status": "error",
            "message": f"Échec de l'authentification Microsoft Graph ({e.response.status_code}).",
            "code": e.response.status_code,
        }
    except Exception as e:
        return {"status": "error", "message": f"Erreur inattendue à l'obtention du token: {e}"}

    message: dict = {
        "subject": subject,
        "body": {"contentType": "HTML", "content": _build_html(body)},
        "toRecipients": [{"emailAddress": {"address": to}}],
    }
    if cc:
        message["ccRecipients"] = [{"emailAddress": {"address": a}} for a in cc]

    if attachments:
        message["attachments"] = [
            {
                "@odata.type": "#microsoft.graph.fileAttachment",
                "name": a["filename"],
                "contentType": a["content_type"],
                "contentBytes": base64.b64encode(a["content_bytes"]).decode("ascii"),
            }
            for a in attachments
        ]

    payload = {"message": message, "saveToSentItems": True}
    url = GRAPH_SENDMAIL_URL_TPL.format(sender=sender)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    try:
        r = requests.post(url, headers=headers, data=json.dumps(payload), timeout=30)
    except requests.Timeout:
        return {"status": "error", "message": "Délai d'attente dépassé lors de l'envoi de l'e-mail."}
    except requests.ConnectionError as e:
        return {"status": "error", "message": f"Erreur réseau: {e}"}
    except requests.RequestException as e:
        return {"status": "error", "message": f"Erreur d'envoi: {e}"}

    if r.status_code in (200, 202):
        log.info("[amennet.mail] sent OK to=%s", to)
        return {
            "status": "success",
            "sent_to": to,
            "sender": sender,
            "subject": subject,
            "message": "E-mail envoyé avec succès.",
        }
    if r.status_code == 401:
        return {"status": "error", "code": 401, "message": "Token Microsoft Graph refusé (401)."}
    if r.status_code == 403:
        return {
            "status": "error",
            "code": 403,
            "message": "Permission Mail.Send manquante ou consentement administrateur requis.",
        }
    if r.status_code == 429:
        return {
            "status": "error",
            "code": 429,
            "message": "Limite de débit Microsoft Graph atteinte. Réessayez dans quelques instants.",
        }
    log.warning("[amennet.mail] graph error %s: %s", r.status_code, r.text[:200])
    return {
        "status": "error",
        "code": r.status_code,
        "message": f"Erreur Microsoft Graph {r.status_code}: {r.text[:200]}",
    }
