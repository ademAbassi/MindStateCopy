import requests
import json
from .config import TENANT_ID, CLIENT_ID, CLIENT_SECRET, SENDER_EMAIL


def get_graph_token():
    """
    Get an OAuth2 access token for Microsoft Graph using client credentials.
    """
    url = f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token"

    data = {
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }

    response = requests.post(url, data=data)

    # DEBUG PRINT
    if response.status_code >= 400:
        print("\n❌ TOKEN ERROR RESPONSE:")
        print(response.text)  # <-- This reveals the real cause

    response.raise_for_status()
    return response.json()["access_token"]


def send_email_graph(to: str, subject: str, body: str):
    """
    Send an email using Microsoft Graph as SENDER_EMAIL.
    """
    access_token = get_graph_token()

    url = f"https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail"

    payload = {
        "message": {
            "subject": subject,
            "body": {
                "contentType": "Text",
                "content": body,
            },
            "toRecipients": [
                {
                    "emailAddress": {
                        "address": to
                    }
                }
            ],
        }
    }

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    response = requests.post(url, headers=headers, data=json.dumps(payload))

    if response.status_code in (200, 202):
        print("✔ Email sent via Microsoft Graph.")
        return {"status": "success", "sent_to": to, "subject": subject}

    print("❌ Graph API error:", response.status_code, response.text)
    return {
        "status": "error",
        "code": response.status_code,
        "response": response.text,
    }
