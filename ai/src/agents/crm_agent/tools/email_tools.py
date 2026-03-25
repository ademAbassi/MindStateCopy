
import re
import json
import uuid
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

# Reutilise le meme email_service que govflow_langchain (Microsoft Graph)
from ai.src.agents.govflow_langchain.services.email_service import send_email_graph

from ..db.odoo_db import fetch_deal_by_id, fetch_deal_messages, fetch_deal_scoring_context, log_email_in_odoo
from ..scoring import score_deal_from_context
from ..llm_client import tools_llm
from ..prompt import EMAIL_GENERATION_PROMPT


# ─── In-memory store for pending emails ──────────────────────────────────────

_pending_emails: dict[str, dict] = {}


# ─── Pydantic Input Schemas ──────────────────────────────────────────────────

class CRMPrepareEmailInput(BaseModel):
    """Schema d'entree pour la preparation d'un email CRM (sans envoi)."""
    deal_id: int = Field(
        ...,
        description="Odoo deal ID (crm_lead.id) to generate the email for"
    )
    to: Optional[str] = Field(
        None,
        description="Recipient email address. If not provided, uses the deal's client email."
    )
    custom_note: Optional[str] = Field(
        None,
        description="Additional note or instruction to include in the email (optional)"
    )


class CRMConfirmEmailInput(BaseModel):
    """Input schema for confirming and sending a prepared CRM email. No parameters required."""
    pass


# ─── Helper ──────────────────────────────────────────────────────────────────

def _markdown_to_html(text: str) -> str:
    """Convert simple markdown text to HTML for the email."""
    lines = text.split("\n")
    result = []
    in_list = False

    for line in lines:
        stripped = line.strip()
        if not stripped:
            if in_list:
                result.append("</ul>")
                in_list = False
            continue

        if stripped.startswith("### "):
            if in_list:
                result.append("</ul>")
                in_list = False
            result.append(f'<h4 style="color:#2c3e50;margin:12px 0 6px 0;">{stripped[4:]}</h4>')
        elif stripped.startswith("## "):
            if in_list:
                result.append("</ul>")
                in_list = False
            result.append(f'<h3 style="color:#2c3e50;margin:12px 0 6px 0;">{stripped[3:]}</h3>')
        elif stripped.startswith("- ") or stripped.startswith("* "):
            if not in_list:
                result.append('<ul style="margin:5px 0;padding-left:20px;">')
                in_list = True
            content = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", stripped[2:])
            result.append(f'<li style="margin:3px 0;">{content}</li>')
        else:
            if in_list:
                result.append("</ul>")
                in_list = False
            content = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", stripped)
            result.append(f'<p style="margin:5px 0;">{content}</p>')

    if in_list:
        result.append("</ul>")
    return "\n".join(result)


# ─── Tool 1: Prepare (generate preview, no send) ────────────────────────────

def prepare_crm_deal_email(
    deal_id: int,
    to: Optional[str] = None,
    custom_note: Optional[str] = None,
) -> dict:
    """
    Genere un email personnalise pour un deal Odoo et retourne un apercu
    SANS l'envoyer. L'email est mis en attente de confirmation.
    Retourne un email_id a utiliser avec confirm_send_crm_email.
    """
    # 1. Recuperer les donnees du deal
    deal = fetch_deal_by_id(deal_id)
    if not deal:
        return {"status": "error", "message": f"Deal ID {deal_id} not found in Odoo."}

    # Auto-fetch client email from deal if not provided
    if not to:
        to = deal.get("client_email") or deal.get("email_from")
    if not to:
        return {"status": "error", "message": f"No client email available for deal {deal_id}. Please provide an email address."}

    print(f"\n[CRM EMAIL] Preparing email for deal_id={deal_id} → {to}")

    messages = fetch_deal_messages(deal_id, limit=5)
    ctx = fetch_deal_scoring_context(deal_id)
    scored = score_deal_from_context(ctx) if ctx else {}

    # 2. Construire le contexte historique
    history_text = "\n".join([
        f"[{m.get('date', '')}] {m.get('author_name', 'Unknown')}: "
        f"{m.get('subject', '')} — {m.get('body', '')}"
        for m in messages
    ]) or "No history available."

    extra = f"\n\nAdditional note to include: {custom_note}" if custom_note else ""

    # 3. Generer le contenu de l'email via LLM
    prompt = EMAIL_GENERATION_PROMPT.format(
        deal_name=deal.get("name", ""),
        client_name=scored.get("client_name", ""),
        client_email=scored.get("client_email", to),
        commercial=scored.get("commercial", ""),
        expected_revenue=deal.get("expected_revenue", 0),
        probability=deal.get("probability", 0),
        stage=scored.get("stage_name", ""),
        deadline=deal.get("date_deadline", "Not defined"),
        score=scored.get("score_total", 0),
        classification=scored.get("classification", ""),
        history=history_text + extra,
    )

    email_content = tools_llm.invoke(prompt).content

    # 4. Extraire sujet et corps
    lines = email_content.strip().split("\n")
    subject_line = lines[0].replace("Objet :", "").replace("Subject:", "").strip()
    body_text = "\n".join(lines[1:]).strip()

    # 5. Construire le HTML (meme design que govflow)
    html_body = f"""<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:'Segoe UI',Arial,sans-serif;line-height:1.5;color:#333;margin:0;padding:0;background:white;">

  <!-- Header -->
  <div style="background:#1a3a5c;padding:18px;text-align:center;">
    <h1 style="color:white;margin:0;font-size:17px;font-weight:600;">CRM Agent — Opportunity Follow-up</h1>
    <p style="color:rgba(255,255,255,0.75);margin:4px 0 0 0;font-size:11px;">
      {scored.get('client_name', '')} | Score: {scored.get('score_total', 0)}/100 — {scored.get('classification', '')}
    </p>
  </div>

  <!-- Deal Info -->
  <div style="background:#f5f6f8;padding:10px 20px;font-size:14px;">
    <strong>Deal:</strong> <span style="color:#1a73e8;font-weight:bold;">{deal.get('name', '')}</span>
    &nbsp;|&nbsp;
    <strong>Amount:</strong> {deal.get('expected_revenue', 0):,.0f} TND
    &nbsp;|&nbsp;
    <strong>Stage:</strong> {scored.get('stage_name', '')}
  </div>

  <!-- Email Body -->
  <div style="padding:16px 24px;font-size:13px;">
    {_markdown_to_html(body_text)}
  </div>

  <!-- Footer -->
  <div style="background:#1a3a5c;color:white;padding:12px;text-align:center;margin-top:20px;">
    <p style="margin:0;font-size:12px;">Automatically generated by <strong>CRM Agent</strong></p>
  </div>

</body>
</html>"""

    # 6. Stocker en attente de confirmation
    email_id = str(uuid.uuid4())
    _pending_emails[email_id] = {
        "to": to,
        "subject": subject_line,
        "html_body": html_body,
        "deal_name": deal.get("name", ""),
        "deal_id": deal_id,
    }

    print(f"   Subject: {subject_line}")
    print(f"   Deal: {deal.get('name')} | Score: {scored.get('score_total')}/100")
    print(f"   Email prepared (email_id={email_id}) — awaiting confirmation")

    return {
        "status": "pending_confirmation",
        "email_id": email_id,
        "to": to,
        "subject": subject_line,
        "body_preview": body_text,
        "deal_name": deal.get("name"),
        "message": (
            f"Email pret a envoyer a {to}. "
            f"Objet : {subject_line}. "
            f"Demandez la confirmation a l'utilisateur avant d'envoyer. "
            f"Quand l'utilisateur confirme, appelez confirm_send_crm_email (sans parametres)."
        ),
    }


# ─── Tool 2: Confirm & Send ─────────────────────────────────────────────────

def confirm_send_crm_email() -> dict:
    """
    Envoie le dernier email CRM prepare via prepare_crm_deal_email.
    A appeler UNIQUEMENT apres confirmation explicite de l'utilisateur.
    Aucun parametre requis — envoie automatiquement le dernier email en attente.
    """
    if not _pending_emails:
        return {
            "status": "error",
            "message": "Aucun email en attente de confirmation. "
                       "Utilisez d'abord prepare_crm_deal_email pour generer un email."
        }

    email_id = list(_pending_emails.keys())[-1]
    pending = _pending_emails.pop(email_id)
    print(f"[CRM EMAIL] Auto-selected pending email: {email_id}")

    print(f"\n[CRM EMAIL] Sending confirmed email (email_id={email_id}) → {pending['to']}")
    print(f"   Subject: {pending['subject']}")
    print(f"   Deal: {pending['deal_name']}")

    result = send_email_graph(
        to=pending["to"],
        subject=pending["subject"],
        body=pending["html_body"],
        content_type="HTML",
    )

    if result.get("status") == "success":
        print(f"Email sent successfully to {pending['to']}")

        # Enregistrer l'email dans l'historique Odoo
        deal_id = pending.get("deal_id")
        if deal_id:
            try:
                log_email_in_odoo(
                    deal_id=deal_id,
                    subject=pending["subject"],
                    body_html=pending["html_body"],
                    email_to=pending["to"],
                )
                print(f"[CRM EMAIL] Email logged in Odoo for deal {deal_id}")
            except Exception as e:
                print(f"[CRM EMAIL] Warning: could not log email in Odoo: {e}")

        return {
            "status": "success",
            "message": f"Email sent successfully to {pending['to']}",
            "sent_to": pending["to"],
            "subject": pending["subject"],
            "deal_name": pending["deal_name"],
        }
    else:
        print(f"Email sending failed: {result.get('message')}")
        return {
            "status": "error",
            "message": result.get("message", "Sending failed"),
        }


# ─── LangChain Tools ─────────────────────────────────────────────────────────

crm_prepare_email_tool = StructuredTool.from_function(
    name="prepare_crm_deal_email",
    description=(
        "Generate a personalized follow-up email for an Odoo CRM deal "
        "and return a preview (subject + body) WITHOUT sending it. "
        "Only deal_id is required — the client email is automatically fetched from Odoo. "
        "DO NOT call this tool when the user says 'yes' or confirms sending. "
        "To send, use confirm_send_crm_email."
    ),
    func=prepare_crm_deal_email,
    args_schema=CRMPrepareEmailInput,
)

crm_confirm_email_tool = StructuredTool.from_function(
    name="confirm_send_crm_email",
    description=(
        "Send the last CRM email prepared by prepare_crm_deal_email. "
        "Call this tool when the user confirms sending (says 'yes', 'send', 'confirm', 'ok', 'go'). "
        "No parameters required — the pending email is automatically selected. "
        "NEVER call prepare_crm_deal_email when the user confirms, use THIS tool instead."
    ),
    func=confirm_send_crm_email,
    args_schema=CRMConfirmEmailInput,
)
