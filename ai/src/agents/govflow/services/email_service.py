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
    print(f"\n📧 [GOVFLOW EMAIL] Sending fiscal report to {to}")
    print(f"   Company: {company_name}")
    
    # Language detection from user_query (passed via 'language' parameter)
    # The 'language' parameter contains the original user query, so we detect from it
    is_english = True  # Default to English
    
    if language:
        # Check if it's an explicit language code
        if language.lower() in ['en', 'english']:
            is_english = True
        elif language.lower() in ['fr', 'french', 'francais']:
            is_english = False
        else:
            # Detect from user_query content
            query_lower = language.lower()
            french_indicators = ['envoyer', 'email', 'adresse', 'oui', 'merci', 'bonjour', 
                               's\'il vous', 'contrôle', 'rapport', 'fiscale', 'à', 'mon']
            english_indicators = ['send', 'email', 'yes', 'please', 'thanks', 'hello',
                                'report', 'fiscal', 'my', 'to']
            
            french_count = sum(1 for word in french_indicators if word in query_lower)
            english_count = sum(1 for word in english_indicators if word in query_lower)
            
            # French if more French words found
            is_english = english_count > french_count
    
    print(f"   Language: {'English' if is_english else 'French'} (from user query)")
    
    # Use hardcoded labels based on detected language (fast, no LLM needed)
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
        
        # 100% UNIVERSAL EMAIL PROMPT FILTER
        # Uses ONLY the 📧 emoji as marker - works for ANY language
        # Strategy: Find 📧, go backward to find the last sentence boundary (. or newline)
        # and cut everything from there
        
        if '📧' in text:
            emoji_pos = text.find('📧')
            before_emoji = text[:emoji_pos]
            
            # Find the last sentence boundary before the emoji
            # A sentence boundary can be: period, newline, or section marker
            
            # Option 1: Find last period that ends a complete sentence
            # (Not followed by a number, which would be like "1.5" or "A.")
            last_period = -1
            for i in range(len(before_emoji) - 1, -1, -1):
                if before_emoji[i] == '.':
                    # Check it's not part of a number or section marker
                    # Valid sentence end: period followed by space and capital letter or newline
                    if i + 1 < len(before_emoji):
                        next_char = before_emoji[i + 1]
                        # If next char is space followed by capital, it's likely a new sentence
                        if next_char == ' ' and i + 2 < len(before_emoji):
                            after_space = before_emoji[i + 2]
                            # New sentence starts with capital - this period ends previous sentence
                            if after_space.isupper():
                                last_period = i + 1  # Include the period, cut after it
                                break
                    elif i + 1 == len(before_emoji):
                        # Period at end
                        last_period = i + 1
                        break
            
            # Option 2: Find last newline before emoji
            last_newline = before_emoji.rfind('\n')
            
            # Use whichever is closer to the emoji (most likely start of email prompt)
            cut_position = max(last_period, last_newline)
            
            if cut_position > 0:
                text = text[:cut_position].rstrip()
            else:
                # Fallback: just cut at emoji
                text = before_emoji.rstrip()
        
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
        
        # Remove "D. Generated Files / Fichiers générés" section with all its content
        # This pattern captures the header and all bullet points until the next section
        text = re.sub(
            r'(###?\s*)?\*{0,2}D\.?\s*(Generated\s*Files|Fichiers\s*générés).*?(?=(###?\s*)?\*{0,2}[E-Z]\.|$)',
            '',
            text,
            flags=re.IGNORECASE | re.DOTALL
        )
        
        # Also remove standalone file links sections
        text = re.sub(
            r'(Global\s*Monthly\s*Report|Rapport\s*Mensuel\s*Global)\s*[:\-]?\s*\n.*?\.xlsx.*?\n?',
            '',
            text,
            flags=re.IGNORECASE
        )
        text = re.sub(
            r'(Monthly\s*IS\s*Calculation|Calcul\s*IS\s*Mensuel)\s*[:\-]?\s*\n.*?\.xlsx.*?\n?',
            '',
            text,
            flags=re.IGNORECASE
        )
        text = re.sub(
            r'(Annual\s*IS\s*Report|Rapport\s*IS\s*Annuel)\s*[:\-]?\s*\n.*?\.xlsx.*?\n?',
            '',
            text,
            flags=re.IGNORECASE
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
        
        # Convert headers - compact margins
        text = re.sub(r'^### (.+)$', r'<h3 style="color: #2c3e50; margin: 8px 0 2px 0; font-size: 18px;">\1</h3>', text, flags=re.MULTILINE)
        text = re.sub(r'^## (.+)$', r'<h2 style="color: #2c3e50; margin: 10px 0 3px 0; font-size: 20px;">\1</h2>', text, flags=re.MULTILINE)
        text = re.sub(r'^# (.+)$', r'<h1 style="color: #2c3e50; margin: 10px 0 3px 0; font-size: 22px;">\1</h1>', text, flags=re.MULTILINE)
        
        # Convert **bold** to <strong>
        text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
        
        # Remove orphaned ** markers (leftover from markdown)
        text = re.sub(r'\*{2,}', '', text)
        
        # Remove orphaned quotes and stray characters
        text = re.sub(r'^\s*["\'"]+\s*$', '', text, flags=re.MULTILINE)
        text = re.sub(r'^\s*📧?\s*$', '', text, flags=re.MULTILINE)
        
        # Convert - bullet points to proper list items
        lines = text.split('\n')
        in_list = False
        result = []
        for line in lines:
            stripped = line.strip()
            if stripped.startswith('- '):
                if not in_list:
                    result.append('<ul style="margin: 2px 0; padding-left: 20px; line-height: 1.3; font-size: 15px;">')
                    in_list = True
                result.append(f'<li style="margin: 1px 0; padding: 0;">{stripped[2:]}</li>')
            elif stripped.startswith('• '):
                if not in_list:
                    result.append('<ul style="margin: 2px 0; padding-left: 20px; line-height: 1.3; font-size: 15px;">')
                    in_list = True
                result.append(f'<li style="margin: 1px 0; padding: 0;">{stripped[2:]}</li>')
            else:
                if in_list:
                    result.append('</ul>')
                    in_list = False
                if stripped:  # Only add non-empty lines
                    result.append(line)
        if in_list:
            result.append('</ul>')
        text = '\n'.join(result)
        
        # Remove multiple consecutive newlines and empty lines
        text = re.sub(r'\n\s*\n+', '\n', text)  # Any blank lines to single newline
        text = re.sub(r'\n{2,}', '\n', text)  # Multiple newlines to single
        
        # Convert newlines to <br> but avoid inside lists
        text = text.replace('\n', '<br>')
        
        # Clean up excessive <br> tags - max 1 between elements
        text = re.sub(r'(<br>\s*){2,}', '<br>', text)
        
        # Remove <br> right after list closing tag
        text = re.sub(r'</ul>\s*<br>', '</ul>', text)
        
        # Remove <br> right before headers
        text = re.sub(r'<br>\s*<h([1-6])', r'<h\1', text)
        
        # Remove <br> at start and end
        text = re.sub(r'^(<br>\s*)+', '', text)
        text = re.sub(r'(<br>\s*)+$', '', text)
        
        # Clean up empty paragraphs
        text = re.sub(r'<p[^>]*>\s*</p>', '', text)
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
    <div style="padding: 12px 25px; font-size: 15px; line-height: 1.3;">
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
