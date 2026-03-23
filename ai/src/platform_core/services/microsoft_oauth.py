# ai/src/platform_core/services/microsoft_oauth.py
"""
Microsoft 365 OAuth2 Authorization Code Flow.

Allows each user to connect their own Microsoft 365 account
(Outlook, Teams, SharePoint) via delegated permissions.
"""
import os
import httpx
from datetime import datetime, timedelta
from urllib.parse import urlencode

from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import UserProfileModel

# Azure AD App Registration credentials (same app, but delegated flow)
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID", "")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID", "")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET", "")

# Redirect URI — must match Azure AD app registration
# Dev fallback: http://localhost:8000/auth/microsoft/callback
# Prod: https://ai.mindstate.tech/auth/microsoft/callback
MICROSOFT_REDIRECT_URI = os.getenv(
    "MICROSOFT_REDIRECT_URI",
    "https://ai.mindstate.tech/auth/microsoft/callback"
)

# Scopes for delegated access (user-level)
MICROSOFT_SCOPES = [
    "offline_access",           # Get refresh token
    "User.Read",                # Read user profile / email
    "Mail.Read",                # Read Outlook emails
    "Mail.Send",                # Send emails
    "Calendars.ReadWrite",      # Calendar access
    "Chat.ReadWrite",           # Teams chat
    "ChannelMessage.Send",      # Teams channel messages
    "Team.ReadBasic.All",       # List teams
    "Channel.ReadBasic.All",    # List channels
    "Files.Read.All",           # SharePoint / OneDrive files
    "Sites.Read.All",           # SharePoint sites
]

AUTHORIZE_URL = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize"
TOKEN_URL = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"
GRAPH_ME_URL = "https://graph.microsoft.com/v1.0/me"


def generate_auth_url(user_id: str) -> str:
    """
    Generate the Microsoft OAuth2 authorization URL.
    The user_id is passed as 'state' to identify the user on callback.
    """
    params = {
        "client_id": MICROSOFT_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": MICROSOFT_REDIRECT_URI,
        "scope": " ".join(MICROSOFT_SCOPES),
        "response_mode": "query",
        "state": user_id,
        "prompt": "consent",  # Force consent screen so user sees what they're granting
    }
    return f"{AUTHORIZE_URL}?{urlencode(params)}"


async def exchange_code_for_tokens(code: str) -> dict:
    """
    Exchange the authorization code for access + refresh tokens.
    Returns: { access_token, refresh_token, expires_in, ... }
    """
    async with httpx.AsyncClient() as client:
        response = await client.post(
            TOKEN_URL,
            data={
                "client_id": MICROSOFT_CLIENT_ID,
                "client_secret": MICROSOFT_CLIENT_SECRET,
                "code": code,
                "redirect_uri": MICROSOFT_REDIRECT_URI,
                "grant_type": "authorization_code",
                "scope": " ".join(MICROSOFT_SCOPES),
            },
        )
        response.raise_for_status()
        return response.json()


async def refresh_access_token(refresh_token: str) -> dict:
    """
    Use the refresh token to get a new access token.
    Returns: { access_token, refresh_token, expires_in, ... }
    """
    async with httpx.AsyncClient() as client:
        response = await client.post(
            TOKEN_URL,
            data={
                "client_id": MICROSOFT_CLIENT_ID,
                "client_secret": MICROSOFT_CLIENT_SECRET,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
                "scope": " ".join(MICROSOFT_SCOPES),
            },
        )
        response.raise_for_status()
        return response.json()


async def get_user_email(access_token: str) -> str:
    """Fetch the user's email from Microsoft Graph /me endpoint."""
    async with httpx.AsyncClient() as client:
        response = await client.get(
            GRAPH_ME_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        data = response.json()
        return data.get("mail") or data.get("userPrincipalName", "")


def save_microsoft_tokens(
    db: Session,
    user_id: str,
    access_token: str,
    refresh_token: str,
    expires_in: int,
    email: str,
):
    """Save Microsoft OAuth tokens to user profile."""
    profile = db.get(UserProfileModel, user_id)
    if not profile:
        profile = UserProfileModel(user_id=user_id)
        db.add(profile)

    profile.microsoft_access_token = access_token
    profile.microsoft_refresh_token = refresh_token
    profile.microsoft_token_expiry = datetime.utcnow() + timedelta(seconds=expires_in)
    profile.microsoft_email = email

    # Auto-enable Microsoft connectors
    profile.connector_outlook = True
    profile.connector_teams = True
    profile.connector_sharepoint = True

    db.commit()
    db.refresh(profile)
    return profile


def disconnect_microsoft(db: Session, user_id: str):
    """Remove Microsoft OAuth tokens from user profile."""
    profile = db.get(UserProfileModel, user_id)
    if profile:
        profile.microsoft_access_token = None
        profile.microsoft_refresh_token = None
        profile.microsoft_token_expiry = None
        profile.microsoft_email = None
        profile.connector_outlook = False
        profile.connector_teams = False
        profile.connector_sharepoint = False
        db.commit()


async def get_valid_access_token(db: Session, user_id: str) -> str | None:
    """
    Get a valid access token for the user.
    Auto-refreshes if expired.
    Returns None if user not connected.
    """
    profile = db.get(UserProfileModel, user_id)
    if not profile or not profile.microsoft_refresh_token:
        return None

    # Check if token is still valid (with 5min buffer)
    if profile.microsoft_token_expiry and profile.microsoft_token_expiry > datetime.utcnow() + timedelta(minutes=5):
        return profile.microsoft_access_token

    # Token expired — refresh it
    try:
        token_data = await refresh_access_token(profile.microsoft_refresh_token)
        profile.microsoft_access_token = token_data["access_token"]
        profile.microsoft_refresh_token = token_data.get("refresh_token", profile.microsoft_refresh_token)
        profile.microsoft_token_expiry = datetime.utcnow() + timedelta(seconds=token_data["expires_in"])
        db.commit()
        return profile.microsoft_access_token
    except Exception:
        # Refresh failed — user needs to re-authenticate
        return None
