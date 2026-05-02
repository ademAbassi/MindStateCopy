# ai/src/platform_core/services/microsoft_oauth.py
"""
Microsoft 365 OAuth2 Authorization Code Flow (multi-tenant).

Allows ANY user — personal Microsoft account (Outlook.com, Hotmail, Live)
or work/school account (Microsoft 365 from any organization) — to connect
their account to MindState AI via delegated permissions.

Tenant configuration:
  - "common"        → personal + work/school accounts (recommended for B2B SaaS)
  - "organizations" → only work/school accounts (any tenant)
  - "consumers"     → only personal accounts
  - "<GUID>"        → only one specific tenant

We use a SEPARATE env var (MICROSOFT_DELEGATED_TENANT) so we don't break
the legacy server-to-server flows that still need a fixed tenant
(MICROSOFT_TENANT_ID is used in client_credentials flows elsewhere).
"""
import logging
import os
from datetime import datetime, timedelta
from urllib.parse import urlencode

import httpx
from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import UserProfileModel

log = logging.getLogger("platform_core")

# Azure AD App Registration credentials (delegated flow — multi-tenant app).
# IMPORTANT: in the Azure portal, the app registration must be configured with
# "Supported account types" = "Accounts in any organizational directory and
# personal Microsoft accounts" to allow MICROSOFT_DELEGATED_TENANT="common".
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID", "")  # legacy, server-to-server flows
MICROSOFT_DELEGATED_TENANT = os.getenv("MICROSOFT_DELEGATED_TENANT", "common")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID", "")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET", "")

MICROSOFT_REDIRECT_URI = os.getenv(
    "MICROSOFT_REDIRECT_URI",
    "https://ai.mindstate.tech/auth/microsoft/callback"
)

# Default scopes — minimal set that does NOT require admin consent.
# These work for both personal accounts and work/school accounts.
MICROSOFT_DEFAULT_SCOPES = [
    "offline_access",          # Get refresh token
    "openid",
    "profile",
    "email",
    "User.Read",               # Read user profile
    "Mail.Read",               # Read Outlook emails
    "Mail.Send",               # Send emails
    "Calendars.ReadWrite",     # Calendar access
    "Chat.ReadWrite",          # Teams chat (work/school only)
]

# Advanced scopes — require admin consent in most tenants.
# Only request these when the user explicitly needs SharePoint/Teams admin features.
MICROSOFT_ADVANCED_SCOPES = [
    "Files.Read.All",
    "Sites.Read.All",
    "Team.ReadBasic.All",
    "Channel.ReadBasic.All",
    "ChannelMessage.Send",
]

AUTHORIZE_URL = f"https://login.microsoftonline.com/{MICROSOFT_DELEGATED_TENANT}/oauth2/v2.0/authorize"
TOKEN_URL = f"https://login.microsoftonline.com/{MICROSOFT_DELEGATED_TENANT}/oauth2/v2.0/token"
ADMIN_CONSENT_URL = f"https://login.microsoftonline.com/organizations/v2.0/adminconsent"
GRAPH_ME_URL = "https://graph.microsoft.com/v1.0/me"


def _build_scopes(advanced: bool = False) -> list[str]:
    """Return the scope list — extended with advanced scopes if requested."""
    if advanced:
        return MICROSOFT_DEFAULT_SCOPES + MICROSOFT_ADVANCED_SCOPES
    return MICROSOFT_DEFAULT_SCOPES


def generate_auth_url(user_id: str, advanced: bool = False) -> str:
    """
    Generate the Microsoft OAuth2 authorization URL.
    The user_id is passed as 'state' to identify the user on callback.

    `advanced=True` requests SharePoint/Teams admin scopes (will trigger
    "Need admin approval" for users whose tenant doesn't pre-consent).
    """
    scopes = _build_scopes(advanced=advanced)
    params = {
        "client_id": MICROSOFT_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": MICROSOFT_REDIRECT_URI,
        "scope": " ".join(scopes),
        "response_mode": "query",
        "state": user_id,
        "prompt": "select_account",  # Always show account picker — better UX for SaaS
    }
    return f"{AUTHORIZE_URL}?{urlencode(params)}"


def generate_admin_consent_url(tenant_hint: str | None = None) -> str:
    """
    Generate an admin-consent URL. An IT admin clicks this once to pre-approve
    the MindState AI app for their entire organization. After that, all users
    of that tenant connect without seeing scary "approval required" warnings.
    """
    # For admin consent, we request the full set of scopes (default + advanced)
    # so the admin can approve everything at once.
    scopes = _build_scopes(advanced=True)
    params = {
        "client_id": MICROSOFT_CLIENT_ID,
        "redirect_uri": MICROSOFT_REDIRECT_URI,
        "state": "admin_consent",
        "scope": " ".join(scopes),
    }
    # If we know the tenant ID, we can target it directly
    base_url = ADMIN_CONSENT_URL
    if tenant_hint:
        base_url = f"https://login.microsoftonline.com/{tenant_hint}/v2.0/adminconsent"

    return f"{base_url}?{urlencode(params)}"


async def exchange_code_for_tokens(code: str, advanced: bool = False) -> dict:
    """
    Exchange the authorization code for access + refresh tokens.
    """
    scopes = _build_scopes(advanced=advanced)
    async with httpx.AsyncClient() as client:
        response = await client.post(
            TOKEN_URL,
            data={
                "client_id": MICROSOFT_CLIENT_ID,
                "client_secret": MICROSOFT_CLIENT_SECRET,
                "code": code,
                "redirect_uri": MICROSOFT_REDIRECT_URI,
                "grant_type": "authorization_code",
                "scope": " ".join(scopes),
            },
        )
        response.raise_for_status()
        return response.json()


async def refresh_access_token(refresh_token: str) -> dict:
    """
    Use the refresh token to get a new access token.
    """
    # Note: for refresh, we don't need to specify scopes unless we want to downscope.
    # Microsoft returns tokens for all previously granted scopes.
    async with httpx.AsyncClient() as client:
        response = await client.post(
            TOKEN_URL,
            data={
                "client_id": MICROSOFT_CLIENT_ID,
                "client_secret": MICROSOFT_CLIENT_SECRET,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        response.raise_for_status()
        return response.json()


async def get_user_info(access_token: str) -> dict:
    """
    Fetch user profile from Microsoft Graph.
    Returns a dict with email and account_type ('work' or 'personal').
    """
    async with httpx.AsyncClient() as client:
        response = await client.get(
            GRAPH_ME_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        data = response.json()

        email = data.get("mail") or data.get("userPrincipalName", "")

        # Heuristic to detect account type:
        # Personal accounts usually have a GUID-like id and no 'jobTitle' or 'officeLocation'
        # Work accounts usually have these fields (even if empty) and a different ID format.
        # A more robust way is to check the 'idToken' claims if available.
        is_personal = "live.com" in email.lower() or "outlook.com" in email.lower() or "hotmail." in email.lower()
        account_type = "personal" if is_personal else "work"

        return {
            "email": email,
            "account_type": account_type,
            "display_name": data.get("displayName"),
        }


def save_microsoft_tokens(
        db: Session,
        user_id: str,
        access_token: str,
        refresh_token: str,
        expires_in: int,
        email: str,
        account_type: str = "work",
):
    """Save Microsoft OAuth tokens and metadata to user profile."""
    profile = db.get(UserProfileModel, user_id)
    if not profile:
        profile = UserProfileModel(user_id=user_id)
        db.add(profile)

    profile.microsoft_access_token = access_token
    profile.microsoft_refresh_token = refresh_token
    profile.microsoft_token_expiry = datetime.utcnow() + timedelta(seconds=expires_in)
    profile.microsoft_email = email

    # New field to track account type
    if hasattr(profile, "microsoft_account_type"):
        profile.microsoft_account_type = account_type

    # Auto-enable connectors based on account type
    profile.connector_outlook = True
    if account_type == "work":
        profile.connector_teams = True
        profile.connector_sharepoint = True
    else:
        # Personal accounts don't have Teams/SharePoint in the same way
        profile.connector_teams = False
        profile.connector_sharepoint = False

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
        if hasattr(profile, "microsoft_account_type"):
            profile.microsoft_account_type = None

        profile.connector_outlook = False
        profile.connector_teams = False
        profile.connector_sharepoint = False
        db.commit()


async def get_valid_access_token(db: Session, user_id: str) -> str | None:
    """
    Get a valid access token for the user.
    Auto-refreshes if expired.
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
    except Exception as e:
        log.error(f"Failed to refresh Microsoft token for user {user_id}: {e}")
        return None
