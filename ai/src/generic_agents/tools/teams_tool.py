# ai/src/generic_agents/tools/teams_tool.py
"""
Microsoft Teams tool for the generic agent.
Sends messages to a Teams channel via Microsoft Graph API.
"""
from typing import Optional, List
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..services.graph_teams_service import send_teams_message_graph
from ..utils.logger import log


class TeamsMessageInput(BaseModel):
    team_id: str = Field(
        ...,
        description=(
            "The Microsoft Teams team ID (GUID). "
            "Ask the user for this if not provided."
        )
    )
    channel_id: str = Field(
        ...,
        description=(
            "The Teams channel ID (GUID). "
            "Ask the user for this if not provided."
        )
    )
    message: str = Field(
        ...,
        description="The message content to post in the Teams channel."
    )
    subject: Optional[str] = Field(
        default=None,
        description="Optional subject/title for the Teams message."
    )


def teams_message_sender(
    team_id: str,
    channel_id: str,
    message: str,
    subject: Optional[str] = None,
) -> dict:
    log.info(f"[TEAMS_TOOL] Sending message to team={team_id}, channel={channel_id}")
    result = send_teams_message_graph(
        team_id=team_id,
        channel_id=channel_id,
        message=message,
        subject=subject,
    )
    return result


teams_tool = StructuredTool(
    name="send_teams_message",
    description=(
        "Send a message to a Microsoft Teams channel. "
        "Requires the team ID and channel ID (GUIDs). "
        "Use this when the user asks to post or send something to Teams."
    ),
    func=teams_message_sender,
    args_schema=TeamsMessageInput,
)
