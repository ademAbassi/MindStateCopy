# ai/src/generic_agents/services/graph_teams_service.py
"""
Microsoft Teams Graph API service.
Posts messages to Teams channels using the Microsoft Graph API.
"""
import os
import json
import requests
import markdown
from dotenv import load_dotenv

from ..utils.logger import log

load_dotenv()

MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")


def get_graph_token() -> str:
    """
    Get an OAuth2 access token for Microsoft Graph using client credentials.
    """
    log.info("[GRAPH_TEAMS] Requesting access token from Microsoft Graph")
    url = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"

    data = {
        "client_id": MICROSOFT_CLIENT_ID,
        "client_secret": MICROSOFT_CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }

    response = requests.post(url, data=data, timeout=15)

    if response.status_code >= 400:
        log.info(f"[GRAPH_TEAMS] Token error: {response.text}")

    response.raise_for_status()
    log.info("[GRAPH_TEAMS] Successfully obtained access token")
    return response.json()["access_token"]


def _build_html_body(message: str) -> str:
    """Convert markdown message to HTML for Teams."""
    body_html = markdown.markdown(message, extensions=["tables", "nl2br"])
    return body_html


def send_teams_message_graph(
    team_id: str,
    channel_id: str,
    message: str,
    subject: str = None,
) -> dict:
    """
    Send a message to a Microsoft Teams channel via Graph API.

    https://learn.microsoft.com/en-us/graph/api/channel-post-messages
    """
    log.info(f"[GRAPH_TEAMS] Sending message to team={team_id}, channel={channel_id}")

    # Get access token
    try:
        access_token = get_graph_token()
    except requests.HTTPError as e:
        error_msg = f"Failed to get access token: {e.response.status_code} - {e.response.text}"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg}
    except Exception as e:
        error_msg = f"Unexpected error getting token: {str(e)}"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg}

    url = f"https://graph.microsoft.com/v1.0/teams/{team_id}/channels/{channel_id}/messages"

    # Build the message payload
    body_content = _build_html_body(message)
    payload: dict = {
        "body": {
            "contentType": "html",
            "content": body_content,
        }
    }

    if subject:
        payload["subject"] = subject

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            url,
            headers=headers,
            data=json.dumps(payload),
            timeout=30,
        )
    except requests.Timeout:
        error_msg = "Request timed out after 30 seconds"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.ConnectionError as e:
        error_msg = f"Network connection error: {str(e)}"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.RequestException as e:
        error_msg = f"Request failed: {str(e)}"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg}

    # Response handling
    if response.status_code in (200, 201):
        data = response.json()
        log.info(f"[GRAPH_TEAMS] Message sent successfully, id={data.get('id')}")
        return {
            "status": "success",
            "message_id": data.get("id"),
            "web_url": data.get("webUrl"),
            "note": "Message posted to Teams channel successfully",
        }

    elif response.status_code == 401:
        error_msg = "Unauthorized - Check access token or app permissions"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg, "code": 401}

    elif response.status_code == 403:
        error_msg = (
            "Forbidden - The app needs 'ChannelMessage.Send' permission "
            "and admin consent in Azure AD"
        )
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg, "code": 403}

    elif response.status_code == 404:
        error_msg = "Team or channel not found - Check the team_id and channel_id"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {"status": "error", "message": error_msg, "code": 404}

    elif response.status_code == 429:
        error_msg = "Throttled - Too many requests"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {
            "status": "error",
            "message": error_msg,
            "code": 429,
            "retry_after": response.headers.get("Retry-After"),
        }

    else:
        error_msg = f"Graph API error {response.status_code}: {response.text}"
        log.info(f"[GRAPH_TEAMS] {error_msg}")
        return {
            "status": "error",
            "code": response.status_code,
            "response": response.text,
            "message": error_msg,
        }
