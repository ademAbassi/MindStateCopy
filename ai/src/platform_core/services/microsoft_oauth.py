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
    "https://ai.mindstate.tech/ai/auth/microsoft/callback"
)

# Default scopes — minimal set that does NOT require admin consent.
# These work for both personal accounts and work/school accounts.
MICROSOFT_DEFAULT_SCOPES = [
    "offline_access",          # Get refresh token
    "openid",
    "profile",
    "email",
    "User.Read",               # Basic profile
    "Mail.Read",               # Read emails
    "Mail.Send",               # Send emails
    "Calendars.ReadWrite",     # Manage calendar
]

# Advanced scopes — these might require admin consent in some organizations.
MICROSOFT_ADVANCED_SCOPES = [
    "Chat.ReadWrite",          # Teams chat
    "Files.Read.All",          # SharePoint/OneDrive files
    "Sites.Read.All",          # SharePoint sites
    "Team.ReadBasic.All",      # Teams info
    "Channel.ReadBasic.All",   # Channel info
    "ChannelMessage.Send",     # Send Teams messages
]

AUTHORIZE_URL = f"https://login.microsoftonline.com/{MICROSOFT_DELEGATED_TENANT}/oauth2/v2.0/authorize"
TOKEN_URL = f"https://login.microsoftonline.com/{MICROSOFT_DELEGATED_TENANT}/oauth2/v2.0/token"
ADMIN_CONSENT_URL = f"https://login.microsoftonline.com/{MICROSOFT_DELEGATED_TENANT}/v2.0/adminconsent"


def _build_scopes(advanced: bool = False) -> list[str]:
    scopes = list(MICROSOFT_DEFAULT_SCOPES)
    if advanced:
        scopes.extend(MICROSOFT_ADVANCED_SCOPES)
    return scopes


def generate_auth_url(user_id: str, advanced: bool = False) -> str:
    """
    Generate the Microsoft login URL for a specific user.
    """
    scopes = _build_scopes(advanced=advanced)
    params = {
        "client_id": MICROSOFT_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": MICROSOFT_REDIRECT_URI,
        "response_mode": "query",
        "scope": " ".join(scopes),
        "state": user_id,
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
        payload = {
            "client_id": MICROSOFT_CLIENT_ID,
            "client_secret": MICROSOFT_CLIENT_SECRET,
            "code": code,
            "redirect_uri": MICROSOFT_REDIRECT_URI,
            "grant_type": "authorization_code",
            "scope": " ".join(scopes),
        }
        log.info(f"[MICROSOFT_OAUTH] Exchanging code for tokens. Redirect URI: {MICROSOFT_REDIRECT_URI}")
        response = await client.post(TOKEN_URL, data=payload)
        
        if response.status_code != 200:
            log.error(f"[MICROSOFT_OAUTH] Token exchange failed. Status: {response.status_code}, Response: {response.text}")
            # Log payload keys (not values for security) to verify they are present
            log.error(f"[MICROSOFT_OAUTH] Payload keys: {list(payload.keys())}")
            raise Exception(f"Failed to exchange code for tokens: {response.text}")
            
        return response.json()


async def refresh_microsoft_token(refresh_token: str) -> dict:
    """
    Use a refresh token to get a new access token.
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
        if response.status_code != 200:
            raise Exception(f"Failed to refresh token: {response.text}")
        return response.json()


async def get_user_info(access_token: str) -> dict:
    """
    Fetch basic user info from Microsoft Graph.
    """
    async with httpx.AsyncClient() as client:
        response = await client.get(
            "https://graph.microsoft.com/v1.0/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if response.status_code != 200:
            raise Exception(f"Failed to fetch user info: {response.text}")
        
        data = response.json()
        
        # Heuristic to detect account type
        # Work/School accounts usually have 'jobTitle', 'officeLocation', etc.
        # Personal accounts often have fewer fields or specific ones.
        # We can also check the email domain or the presence of certain Graph fields.
        is_work = data.get("jobTitle") is not None or data.get("officeLocation") is not None
        
        return {
            "email": data.get("mail") or data.get("userPrincipalName"),
            "display_name": data.get("displayName"),
            "account_type": "work" if is_work else "personal"
        }


def save_microsoft_tokens(
    db: Session,
    user_id: str,
    access_token: str,
    refresh_token: str,
    expires_in: int,
    email: str,
    account_type: str,
):
    """
    Save or update Microsoft tokens in the UserProfileModel.
    """
    profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
    if not profile:
        profile = UserProfileModel(user_id=user_id)
        db.add(profile)

    profile.microsoft_access_token = access_token
    profile.microsoft_refresh_token = refresh_token
    profile.microsoft_token_expiry = datetime.utcnow() + timedelta(seconds=expires_in)
    profile.microsoft_email = email
    profile.microsoft_account_type = account_type
    
    db.commit()
