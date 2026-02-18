# ai/src/generic_agents/tools/slack_tool.py
"""
Slack tool for the generic agent.
Posts messages to Slack channels via the Slack Web API.
"""
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..services.slack_service import send_slack_message
from ..utils.logger import log


class SlackMessageInput(BaseModel):
    channel: str = Field(
        ...,
        description=(
            "The Slack channel ID (e.g. C01234ABCDE) or channel name (e.g. #general). "
            "Ask the user for this if not provided. "
            "Channel IDs are preferred and can be found by right-clicking a channel in Slack → Copy link."
        )
    )
    message: str = Field(
        ...,
        description=(
            "The message text to post. "
            "Supports Slack mrkdwn formatting: *bold*, _italic_, `code`, ```code block```."
        )
    )
    thread_ts: Optional[str] = Field(
        default=None,
        description=(
            "Optional thread timestamp to reply in a thread. "
            "Leave empty to post a new top-level message."
        )
    )


def slack_message_sender(
    channel: str,
    message: str,
    thread_ts: Optional[str] = None,
) -> dict:
    log.info(f"[SLACK_TOOL] Sending message to channel={channel}")
    result = send_slack_message(
        channel=channel,
        message=message,
        thread_ts=thread_ts,
    )
    return result


slack_tool = StructuredTool(
    name="send_slack_message",
    description=(
        "Post a message to a Slack channel. "
        "Requires the channel ID or name. "
        "Use this when the user asks to send or post something to Slack."
    ),
    func=slack_message_sender,
    args_schema=SlackMessageInput,
)
