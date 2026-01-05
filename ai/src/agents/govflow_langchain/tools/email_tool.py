"""
GovFlow LangChain - Email Tool for Fiscal Control Reports

Sends fiscal control reports via Microsoft Graph API.
"""
from typing import Optional, List
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

# Use local email service (independent from bank_chat)
from ai.src.agents.govflow_langchain.services.email_service import send_email_graph


class FiscalEmailInput(BaseModel):
    """Input schema for fiscal control email"""
    to: str = Field(..., description="Recipient email address")
    company_name: str = Field(..., description="Company name for the subject")
    report_body: str = Field(..., description="The fiscal audit report content")
    global_file_url: Optional[str] = Field(None, description="URL to download global cross file")
    is_mensuel_url: Optional[str] = Field(None, description="URL to download monthly IS file")
    is_annuel_url: Optional[str] = Field(None, description="URL to download yearly IS file")


def send_fiscal_report_email(
    to: str,
    company_name: str,
    report_body: str,
    global_file_url: Optional[str] = None,
    is_mensuel_url: Optional[str] = None,
    is_annuel_url: Optional[str] = None
) -> dict:
    """
    Send fiscal control report via email with file download links.
    """
    print(f"\n📧 [GOVFLOW EMAIL] Sending fiscal report to {to}")
    print(f"   Company: {company_name}")
    
    # Build subject
    subject = f" Rapport de Contrôle Fiscal - {company_name}"
    
    # Build HTML body with download links
    html_body = f"""
        <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6;">
        <h2 style="color: #2c3e50;">Rapport de Contrôle Fiscal</h2>
        <p><strong>Entreprise:</strong> {company_name}</p>

        <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <pre style="white-space: pre-wrap; font-family: monospace;">{report_body}</pre>
        </div>

        <h3 style="color: #2c3e50;">📎 Fichiers Générés</h3>
        <ul>
        """
    
    if global_file_url:
        html_body += f'<li><a href="{global_file_url}">📊 Tableau Global (Cross)</a></li>\n'
    if is_mensuel_url:
        html_body += f'<li><a href="{is_mensuel_url}">📅 IS Mensuel</a></li>\n'
    if is_annuel_url:
        html_body += f'<li><a href="{is_annuel_url}">📆 IS Annuel</a></li>\n'
    
    html_body += """
</ul>

<p style="color: #7f8c8d; font-size: 12px; margin-top: 30px;">
Ce rapport a été généré automatiquement par le système GovFlow.<br>
Ministère des Finances - Direction Générale des Impôts
</p>
</body>
</html>
"""
    
    # Send via Microsoft Graph (reusing bank_chat service)
    # Note: send_email_graph uses Text contentType, we need to modify for HTML
    # For now, send as plain text with URLs
    plain_body = f"""
RAPPORT DE CONTRÔLE FISCAL
==========================

Entreprise: {company_name}

{report_body}

FICHIERS GÉNÉRÉS:
- Tableau Global: {global_file_url or 'Non disponible'}
- IS Mensuel: {is_mensuel_url or 'Non disponible'}
- IS Annuel: {is_annuel_url or 'Non disponible'}

---
Ce rapport a été généré automatiquement par le système GovFlow.
Ministère des Finances - Direction Générale des Impôts
"""
    
    # Print full email content to console for debugging
    print("\n" + "="*80)
    print("[EMAIL CONTENT - FULL PREVIEW]")
    print("="*80)
    print(f"TO: {to}")
    print(f"SUBJECT: {subject}")
    print("-"*80)
    print(plain_body)
    print("="*80 + "\n")
    
    result = send_email_graph(
        to=to,
        subject=subject,
        body=plain_body
    )
    
    if result.get("status") == "success":
        print(f"✔ Fiscal report email sent to {to}")
        return {
            "status": "success",
            "message": f"Email envoyé avec succès à {to}",
            "sent_to": to,
            "subject": subject
        }
    else:
        print(f"❌ Failed to send email: {result.get('message')}")
        return {
            "status": "error",
            "message": f"Échec de l'envoi: {result.get('message')}"
        }


# Create the LangChain tool
fiscal_email_tool = StructuredTool.from_function(
    name="send_fiscal_report_email",
    description=(
        "Send the fiscal control report by email. "
        "Use this tool ONLY when the user explicitly asks to send the report by email "
        "and has provided their email address. "
        "The tool will attach download links for the generated fiscal files."
    ),
    func=send_fiscal_report_email,
    args_schema=FiscalEmailInput
)
