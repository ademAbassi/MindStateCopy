import os

import openai
import requests

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ai.src.clients.openai_middleware import OpenAIMonitorMiddleware
from ai.src.data.db import get_db


router = APIRouter(prefix="/send", tags=["Email Relay"])


MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL")

GRAPH_TOKEN_URL = "https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"
GRAPH_SENDMAIL_URL = "https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail"


def get_token():
    r = requests.post(GRAPH_TOKEN_URL, data={
        "client_id": MICROSOFT_CLIENT_ID,
        "client_secret": MICROSOFT_CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    })
    return r.json()["access_token"]


@router.post("")
def send_mail(to: str, subject: str, html: str):
    token = get_token()
    headers = {"Authorization": f"Bearer {token}"}

    payload = {
        "message": {
            "subject": subject,
            "body": {"contentType": "HTML", "content": html},
            "toRecipients": [{"emailAddress": {"address": to}}],
        }
    }

    r = requests.post(GRAPH_SENDMAIL_URL, headers=headers, json=payload)
    r.raise_for_status()
    return {"status": "sent"}

