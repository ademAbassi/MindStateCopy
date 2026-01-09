"""
GovFlow - Email Service (Microsoft Graph)

Sends emails via Microsoft Graph API.

"""
import os
import requests
import json
from dotenv import load_dotenv

# Load environment variables
load_dotenv("ai/.env")

# Microsoft Graph credentials (from .env)
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL", "dev@mindstate.tech")


def get_graph_token() -> str:
    """
    Get an OAuth2 access token for Microsoft Graph using client credentials.
    """
    url = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"

    data = {
        "client_id": MICROSOFT_CLIENT_ID,
        "client_secret": MICROSOFT_CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }

    response = requests.post(url, data=data, timeout=30)

    if response.status_code >= 400:
        print("\n TOKEN ERROR RESPONSE:")
        print(response.text)

    response.raise_for_status()
    return response.json()["access_token"]


def send_email_graph(
    to: str,
    subject: str,
    body: str,
    cc: list = None,
    bcc: list = None,
    content_type: str = "Text"
) -> dict:
    """
    Send an email using Microsoft Graph as SENDER_EMAIL.
    
    Args:
        to: Recipient email address
        subject: Email subject
        body: Email body content
        cc: Optional list of CC recipients
        bcc: Optional list of BCC recipients
        content_type: "Text" or "HTML"
    
    Returns:
        dict with status and message
    """
    # Get access token
    try:
        access_token = get_graph_token()
    except requests.HTTPError as e:
        error_msg = f"Failed to get access token: {e.response.status_code} - {e.response.text}"
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg}
    except Exception as e:
        error_msg = f"Unexpected error getting token: {str(e)}"
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg}

    url = f"https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail"

    # Base message structure
    message = {
        "subject": subject,
        "body": {
            "contentType": content_type,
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
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.ConnectionError as e:
        error_msg = f"Network connection error: {str(e)}"
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.RequestException as e:
        error_msg = f"Request failed: {str(e)}"
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg}

    # Response handling
    if response.status_code in (200, 202):
        print(f"✔ Email sent to {to} via Microsoft Graph")
        return {
            "status": "success",
            "sent_to": to,
            "subject": subject,
            "note": "Email accepted for processing"
        }

    elif response.status_code == 401:
        error_msg = "Unauthorized - Check access token"
        print(f" {error_msg}")
        return {"status": "error", "message": error_msg, "code": 401}

    elif response.status_code == 403:
        error_msg = "Forbidden - Missing Mail.Send permission or admin consent"
        print(f"{error_msg}")
        return {"status": "error", "message": error_msg, "code": 403}

    elif response.status_code == 429:
        error_msg = "Throttled - Too many requests"
        print(f"  {error_msg}")
        return {
            "status": "error",
            "message": error_msg,
            "code": 429,
            "retry_after": response.headers.get("Retry-After")
        }

    else:
        error_msg = f"Graph API error {response.status_code}: {response.text}"
        print(f" {error_msg}")
        return {
            "status": "error",
            "code": response.status_code,
            "response": response.text,
            "message": error_msg
        }


def send_fiscal_report_email(
    to: str,
    company_name: str,
    report_body: str,
    global_file_url: str = None,
    is_mensuel_url: str = None,
    is_annuel_url: str = None,
    language: str = None
) -> dict:
    """
    Send fiscal control report via email with file download links.
    
    Args:
        to: Recipient email address
        company_name: Company name for the subject
        report_body: The fiscal audit report content (markdown format)
        global_file_url: URL to download global cross file
        is_mensuel_url: URL to download monthly IS file
        is_annuel_url: URL to download yearly IS file
        language: Language for email content ('en' for English, 'fr' for French). 
                  If None, auto-detect from report_body content.
    
    Returns:
        dict with status and message
    """
    import json
    
    print(f"\n📧 [GOVFLOW EMAIL] Sending fiscal report to {to}")
    print(f"   Company: {company_name}")
    
    # Try to get LLM-generated labels for the email
    labels = None
    try:
        from ai.src.agents.govflow.services.llm_service import LLMService
        from ai.src.agents.govflow.prompts import Prompt
        
        # Use user_query from language parameter if it looks like a query, else use report content
        user_query_for_labels = language if language and len(language) > 5 else None
        
        if user_query_for_labels:
            llm = LLMService()
            prompt = Prompt.generate_email_labels(user_query_for_labels)
            response = llm.call_llm(prompt, temperature=0)
            
            # Parse JSON response
            if response:
                # Clean up response - extract JSON
                response = response.strip()
                if response.startswith("```"):
                    response = response.split("```")[1]
                    if response.startswith("json"):
                        response = response[4:]
                labels = json.loads(response)
                print(f"   LLM Labels: {labels.get('detected_language', 'unknown')} language detected")
    except Exception as e:
        print(f"   [WARN] Failed to get LLM labels: {e}. Using fallback.")
        labels = None
    
    # If LLM labels succeeded, use them
    if labels:
        header_title = labels.get("header_title", "Fiscal Control Report")
        header_subtitle = labels.get("header_subtitle", "Ministry of Finance")
        company_label = labels.get("company_label", "Company")
        files_header = "📁 " + labels.get("files_header", "Available Files")
        global_label = labels.get("global_label", "Global Cross Table")
        mensuel_label = labels.get("mensuel_label", "Monthly IS Calculation")
        annuel_label = labels.get("annuel_label", "Annual IS Summary")
        footer_text = labels.get("footer_text", "Automatically generated by")
        footer_org = labels.get("footer_org", "Ministry of Finance")
        alert_fraud = labels.get("alert_fraud", "FRAUD ALERT DETECTED")
        alert_ok = labels.get("alert_ok", "NO ANOMALY DETECTED")
        email_success = labels.get("email_success", "Email sent successfully to")
        email_error_msg = labels.get("email_error", "Error sending email")
        subject = f"{header_title} - {company_name}"
        is_english = labels.get("detected_language", "en").startswith("en")
    else:
        # Fallback: Auto-detect language from report content
        report_upper = report_body.upper()
        english_keywords = ['EXECUTIVE SUMMARY', 'ANOMALY COUNT', 'CONCLUSION', 'RECOMMENDATION', 
                           'CLIENT NAME', 'AFFECTED MONTHS', 'FISCAL IMPACT', 'TOTAL TO PAY',
                           'FRAUD ALERT', 'NO ANOMALY DETECTED']
        is_english = any(kw in report_upper for kw in english_keywords)
        
        print(f"   Language: {'English' if is_english else 'French'} (fallback detection)")
        
        # Hardcoded fallback labels
        if is_english:
            subject = f"Fiscal Control Report - {company_name}"
            header_title = "Fiscal Control Report"
            header_subtitle = "Ministry of Finance - General Tax Directorate"
            company_label = "Company"
            files_header = "📁 Available Files"
            global_label = "Global Cross Table"
            mensuel_label = "Monthly IS Calculation"
            annuel_label = "Annual IS Summary"
            footer_text = "Automatically generated by"
            footer_org = "Ministry of Finance - General Tax Directorate"
            alert_fraud = "FRAUD ALERT DETECTED"
            alert_ok = "NO ANOMALY DETECTED"
            email_success = "Email sent successfully to"
            email_error_msg = "Error sending email"
        else:
            subject = f"Rapport de Contrôle Fiscal - {company_name}"
            header_title = "Rapport de Contrôle Fiscal"
            header_subtitle = "Ministère des Finances - Direction Générale des Impôts"
            company_label = "Entreprise"
            files_header = "📁 Fichiers disponibles"
            global_label = "Tableau de recoupement global"
            mensuel_label = "Calcul IS mensuel"
            annuel_label = "Récapitulatif IS annuel"
            footer_text = "Généré automatiquement par"
            footer_org = "Ministère des Finances - Direction Générale des Impôts"
            alert_fraud = "ALERTE FRAUDE DÉTECTÉE"
            alert_ok = "AUCUNE ANOMALIE DÉTECTÉE"
            email_success = "Email envoyé avec succès à"
            email_error_msg = "Erreur lors de l'envoi"
    
    # Convert markdown to HTML
    def markdown_to_html(text):
        """Convert markdown to HTML with proper formatting."""
        import re
        
        # Remove duplicate "ALERTE FRAUDE" section (already in banner) - include ** markers
        # This removes BOTH French and English alert headers from the email
        text = re.sub(
            r'\*{0,2}(###?\s*)?(ALERTE\s*FRAUDE|ANOMALIE\s*FISCALE|FRAUD\s*/\s*TAX\s*ANOMALY\s*ALERT|POTENTIAL\s*FRAUD|CHEATING\s*ALERT|NO\s*ANOMALY\s*DETECTED|AUCUNE\s*ANOMALIE)[^\n]*\*{0,2}\n?',
            '',
            text,
            flags=re.IGNORECASE
        )
        
        # Remove the email prompt text (should not be in email body)
        text = re.sub(
            r'📧?\s*Souhaitez-vous recevoir ce rapport par email.*?(?=\n\n|$)',
            '',
            text,
            flags=re.IGNORECASE | re.DOTALL
        )
        text = re.sub(
            r'Si oui,?\s*veuillez me communiquer votre adresse email\.?',
            '',
            text,
            flags=re.IGNORECASE
        )
        
        # Remove "A. Identification" section with company info (already in header)
        text = re.sub(
            r'\*{0,2}(###?\s*)?A\.?\s*Identification.*?(?=\*{0,2}(###?\s*)?[B-Z]\.|$)',
            '',
            text,
            flags=re.IGNORECASE | re.DOTALL
        )
        
        # Clean up orphaned ** markers (leftover from removed sections)
        text = re.sub(r'^\s*\*{2,}\s*$', '', text, flags=re.MULTILINE)
        
        # Remove the "E. Fichiers générés" section entirely (we have dedicated file links)
        text = re.sub(
            r'(###?\s*)?E\.?\s*Fichiers\s*(générés|disponibles).*?(?=(###?\s*)?[A-Z]\.|$)',
            '',
            text,
            flags=re.IGNORECASE | re.DOTALL
        )
        
        # Renumber sections since A was removed: B→A, C→B, D→C, E→D, F→E
        text = re.sub(r'\bB\.\s+', 'A. ', text)
        text = re.sub(r'\bC\.\s+', 'B. ', text)
        text = re.sub(r'\bD\.\s+', 'C. ', text)
        text = re.sub(r'\bE\.\s+', 'D. ', text)
        text = re.sub(r'\bF\.\s+', 'E. ', text)
        
        # Convert markdown links [text](url) to HTML links
        text = re.sub(
            r'\[([^\]]+)\]\((https?://[^)]+)\)',
            r'<a href="\2" style="color: #3498db; text-decoration: underline;">📎 \1</a>',
            text
        )
        
        # Convert raw URLs (http/https) to clean button-style links
        text = re.sub(
            r'(?<!["\'\>=])(https?://[^\s<>\[\]"\']+)',
            r'<a href="\1" style="display: inline-block; background: #3498db; color: white; padding: 4px 10px; border-radius: 4px; text-decoration: none; font-size: 12px; margin: 2px;">📎 Télécharger</a>',
            text
        )
        
        # Convert headers - compact spacing for blocks
        text = re.sub(r'^### (.+)$', r'<h3 style="color: #2c3e50; margin: 8px 0 2px 0; font-size: 14px;">\1</h3>', text, flags=re.MULTILINE)
        text = re.sub(r'^## (.+)$', r'<h2 style="color: #2c3e50; margin: 10px 0 3px 0; font-size: 15px;">\1</h2>', text, flags=re.MULTILINE)
        text = re.sub(r'^# (.+)$', r'<h1 style="color: #2c3e50; margin: 10px 0 3px 0; font-size: 16px;">\1</h1>', text, flags=re.MULTILINE)
        
        # Convert **bold** to <strong>
        text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
        
        # Convert - bullet points to proper list items
        lines = text.split('\n')
        in_list = False
        result = []
        for line in lines:
            stripped = line.strip()
            if stripped.startswith('- '):
                if not in_list:
                    result.append('<ul style="margin: 2px 0; padding-left: 16px; line-height: 1.3;">')
                    in_list = True
                result.append(f'<li style="margin: 0; padding: 1px 0;">{stripped[2:]}</li>')
            elif stripped.startswith('• '):
                if not in_list:
                    result.append('<ul style="margin: 2px 0; padding-left: 16px; line-height: 1.3;">')
                    in_list = True
                result.append(f'<li style="margin: 0; padding: 1px 0;">{stripped[2:]}</li>')
            else:
                if in_list:
                    result.append('</ul>')
                    in_list = False
                if stripped:  # Only add non-empty lines
                    result.append(line)
        if in_list:
            result.append('</ul>')
        text = '\n'.join(result)
        
        # Remove multiple consecutive newlines
        text = re.sub(r'\n{3,}', '\n', text)
        text = re.sub(r'\n{2,}', '\n', text)  # Convert double newlines to single
        
        # Convert newlines to <br> for proper spacing (single line break)
        text = text.replace('\n', '<br>')
        
        # Clean up empty paragraphs and extra spacing
        text = re.sub(r'<p[^>]*>\s*</p>', '', text)
        text = re.sub(r'(<br>\s*){3,}', '<br><br>', text)
        text = text.strip()
        
        return text
    
    # Convert report body to HTML
    html_report = markdown_to_html(report_body)
    
    # Determine if it's an alert or no anomaly
    is_alert = "ALERTE FRAUDE" in report_body.upper() or "FRAUD" in report_body.upper() or "ANOMAL" in report_body.upper()
    if "NO ANOMALY" in report_body.upper() or "AUCUNE ANOMALIE" in report_body.upper():
        is_alert = False
    
    alert_color = "#e74c3c" if is_alert else "#27ae60"
    alert_icon = "⚠️" if is_alert else "✅"
    alert_text = alert_fraud if is_alert else alert_ok
    
    # Build file links section with correct language
    files_html = ""
    if global_file_url or is_mensuel_url or is_annuel_url:
        files_html = f"""
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-top: 20px;">
            <h3 style="color: #2c3e50; margin-top: 0;">{files_header}</h3>
            <ul style="list-style: none; padding: 0;">
        """
        if global_file_url:
            files_html += f'<li style="margin: 8px 0;"><a href="{global_file_url}" style="color: #3498db; text-decoration: none;">{global_label}</a></li>'
        if is_mensuel_url:
            files_html += f'<li style="margin: 8px 0;"><a href="{is_mensuel_url}" style="color: #3498db; text-decoration: none;">{mensuel_label}</a></li>'
        if is_annuel_url:
            files_html += f'<li style="margin: 8px 0;"><a href="{is_annuel_url}" style="color: #3498db; text-decoration: none;">{annuel_label}</a></li>'
        files_html += """
            </ul>
        </div>
        """
    
    # Build complete HTML email
    html_body = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.4; color: #333; margin: 0; padding: 0; background-color: white;">
    
    <!-- Header -->
    <div style="background: #2c3e50; padding: 15px; text-align: center;">
        <h1 style="color: white; margin: 0; font-size: 16px; font-weight: 600;">{header_title}</h1>
        <p style="color: rgba(255,255,255,0.8); margin: 4px 0 0 0; font-size: 11px;">{header_subtitle}</p>
    </div>
    
    <!-- Alert Banner -->
    <div style="background: {alert_color}; color: white; padding: 12px; text-align: center;">
        <span style="font-size: 16px; font-weight: bold;">{alert_icon} {alert_text}</span>
    </div>
    
    <!-- Company Info -->
    <div style="background: #f5f6f8; padding: 10px 20px; font-size: 15px;">
        <strong>{company_label}:</strong> <span style="color: #1a73e8; font-weight: bold;">{company_name}</span>
    </div>
    
    <!-- Report Content -->
    <div style="padding: 12px 20px; font-size: 13px;">
        {html_report}
    </div>
    
    <!-- File Downloads -->
    {files_html}
    
    <!-- Footer -->
    <div style="background: #2c3e50; color: white; padding: 15px; text-align: center; margin-top: 20px;">
        <p style="margin: 0; font-size: 12px;">{footer_text} <strong>GovFlow</strong></p>
        <p style="margin: 4px 0 0 0; font-size: 11px; opacity: 0.7;">{footer_org}</p>
    </div>
    
</body>
</html>
"""
    
    # Print summary to console for debugging
    print(f"\n[EMAIL] Sending HTML email with {len(html_report)} chars report")
    print(f"[EMAIL] Files: global={bool(global_file_url)}, mensuel={bool(is_mensuel_url)}, annuel={bool(is_annuel_url)}")
    
    result = send_email_graph(
        to=to,
        subject=subject,
        body=html_body,
        content_type="HTML"  # IMPORTANT: Send as HTML
    )
    
    if result.get("status") == "success":
        success_msg = f"{email_success} {to}"
        print(f"✔ {success_msg}")
        return {
            "status": "success",
            "message": success_msg,
            "sent_to": to,
            "subject": subject
        }
    else:
        error_msg = f"{email_error_msg}: {result.get('message')}"
        print(f"❌ {error_msg}")
        return {
            "status": "error",
            "message": error_msg
        }
