# ai/src/generic_agents/services/slack_service.py
"""
Slack Web API service.
Posts messages to Slack channels using a Bot Token (xoxb-...).
"""
import os
import json
import requests
from dotenv import load_dotenv

from ..utils.logger import log

load_dotenv()

SLACK_BOT_TOKEN = os.getenv("SLACK_BOT_TOKEN")


def send_slack_message(
    channel: str,
    message: str,
    thread_ts: str = None,
) -> dict:
    """
    Post a message to a Slack channel using the Slack Web API.

    Args:
        channel:   Channel ID (e.g. C01234ABCDE) or name (e.g. #general).
        message:   Message text. Supports Slack mrkdwn formatting.
        thread_ts: Optional thread timestamp to reply in a thread.

    Returns:
        dict with 'status' key ('success' or 'error') and details.

    Docs: https://api.slack.com/methods/chat.postMessage
    """
    log.info(f"[SLACK] Sending message to channel={channel}")

    if not SLACK_BOT_TOKEN:
        error_msg = (
            "SLACK_BOT_TOKEN is not set. "
            "Add it to your .env file and restart the server."
        )
        log.info(f"[SLACK] {error_msg}")
        return {"status": "error", "message": error_msg}

    url = "https://slack.com/api/chat.postMessage"

    payload: dict = {
        "channel": channel,
        "text": message,
        "mrkdwn": True,
    }

    if thread_ts:
        payload["thread_ts"] = thread_ts

    headers = {
        "Authorization": f"Bearer {SLACK_BOT_TOKEN}",
        "Content-Type": "application/json; charset=utf-8",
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
        log.info(f"[SLACK] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.ConnectionError as e:
        error_msg = f"Network connection error: {str(e)}"
        log.info(f"[SLACK] {error_msg}")
        return {"status": "error", "message": error_msg}
    except requests.RequestException as e:
        error_msg = f"Request failed: {str(e)}"
        log.info(f"[SLACK] {error_msg}")
        return {"status": "error", "message": error_msg}

    # Slack always returns 200 — check the JSON body for ok/error
    if response.status_code != 200:
        error_msg = f"Unexpected HTTP status {response.status_code}: {response.text}"
        log.info(f"[SLACK] {error_msg}")
        return {"status": "error", "message": error_msg}

    data = response.json()

    if data.get("ok"):
        ts = data.get("ts")
        log.info(f"[SLACK] Message posted successfully, ts={ts}")
        return {
            "status": "success",
            "ts": ts,
            "channel": data.get("channel"),
            "note": f"Message posted to Slack channel '{channel}' successfully.",
        }

    # Slack error codes
    slack_error = data.get("error", "unknown_error")
    error_messages = {
        "channel_not_found": (
            f"Channel '{channel}' not found. "
            "Make sure the bot is a member of the channel and the ID is correct."
        ),
        "not_in_channel": (
            f"The bot is not a member of '{channel}'. "
            "Invite the bot to the channel first with /invite @BotName."
        ),
        "invalid_auth": (
            "Invalid SLACK_BOT_TOKEN. "
            "Check that the token starts with 'xoxb-' and is correct."
        ),
        "token_revoked": "The Slack bot token has been revoked. Generate a new one.",
        "missing_scope": (
            "The bot token is missing the 'chat:write' scope. "
            "Add it in your Slack App settings under OAuth & Permissions."
        ),
        "ratelimited": "Rate limited by Slack. Please wait a moment and try again.",
        "msg_too_long": "Message is too long. Please shorten it and try again.",
    }
    friendly_msg = error_messages.get(
        slack_error,
        f"Slack API error: {slack_error}"
    )
    log.info(f"[SLACK] API error: {slack_error} — {friendly_msg}")
    return {"status": "error", "message": friendly_msg, "slack_error": slack_error}
