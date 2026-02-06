# ai/src/generic_agents/services/keycloak_exchange.py
import os
from typing import Optional, Dict
import httpx
from dotenv import load_dotenv

from ai.src.utils.logger import log

load_dotenv()

# Keycloak configuration
KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")
CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")


def extract_token(headers: Dict[str, str]) -> str:
    """
    Extract Bearer token from Authorization header.
    
    Args:
        headers: Request headers dict
        
    Returns:
        Extracted token string
        
    Raises:
        ValueError: If token is missing or malformed
    """
    auth = headers.get("Authorization")
    if not auth or not auth.startswith("Bearer "):
        raise ValueError("Missing or invalid Authorization header")
    return auth.split(" ", 1)[1]


async def exchange_token_for_azure(keycloak_token: str) -> Dict[str, str]:
    """
    Exchange Keycloak access token for Azure AD token via Keycloak Token Exchange.
    
    This implements the OAuth 2.0 Token Exchange specification (RFC 8693).
    Keycloak must be configured with Azure AD as an Identity Provider.
    
    Args:
        keycloak_token: The Keycloak access token from the frontend
        
    Returns:
        Dict containing:
            - access_token: Azure AD access token
            - expires_in: Token expiry in seconds
            - token_type: Token type (usually "Bearer")
            
    Raises:
        ValueError: If Keycloak configuration is missing
        httpx.HTTPStatusError: If token exchange fails
    """
    if not all([KEYCLOAK_URL, KEYCLOAK_REALM, CLIENT_ID, CLIENT_SECRET]):
        raise ValueError(
            "Keycloak configuration incomplete. Required: "
            "KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_CLIENT_ID, KEYCLOAK_CLIENT_SECRET"
        )
    
    url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token"
    
    data = {
        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "subject_token": keycloak_token,
        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "requested_issuer": "microsoft"  # Keycloak Identity Provider alias
    }
    
    try:
        log.info(f"[KEYCLOAK_EXCHANGE] Exchanging token for Azure AD access")
        async with httpx.AsyncClient() as client:
            response = await client.post(url, data=data, timeout=10)
            response.raise_for_status()
            
        token_response = response.json()
        log.info(f"[KEYCLOAK_EXCHANGE] Token exchange successful, expires in {token_response.get('expires_in')}s")
        
        return token_response
        
    except httpx.HTTPStatusError as e:
        log.error(f"[KEYCLOAK_EXCHANGE] Token exchange failed: {e.response.status_code} - {e.response.text}")
        raise
    except Exception as e:
        log.error(f"[KEYCLOAK_EXCHANGE] Unexpected error during token exchange: {str(e)}")
        raise


def get_azure_access_token(keycloak_token: str) -> Optional[str]:
    """
    Synchronous wrapper for exchange_token_for_azure that returns just the access token.
    
    Args:
        keycloak_token: The Keycloak access token
        
    Returns:
        Azure AD access token or None if exchange fails
    """
    import asyncio
    
    try:
        token_response = asyncio.run(exchange_token_for_azure(keycloak_token))
        return token_response.get("access_token")
    except Exception as e:
        log.error(f"[KEYCLOAK_EXCHANGE] Failed to get Azure token: {str(e)}")
        return None
