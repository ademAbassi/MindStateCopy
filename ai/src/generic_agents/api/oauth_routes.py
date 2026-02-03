# ai/src/generic_agents/api/oauth_routes.py
import os
import secrets
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
import httpx

from ai.src.data.database import get_db
from ai.src.generic_agents.services.token_service import TokenService
from ai.src.keycloak_client import keycloak_openid


router = APIRouter(prefix="/oauth", tags=["oauth"])


# In-memory state store (use Redis in production)
oauth_states = {}


def get_current_user_id(request: Request) -> str:
    """
    Extract user ID from Keycloak JWT token in Authorization header.
    
    Args:
        request: FastAPI request object
        
    Returns:
        User ID from token
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")
    
    token = auth_header.split(" ")[1]
    
    try:
        # Verify and decode token
        token_info = keycloak_openid.introspect(token)
        if not token_info.get("active"):
            raise HTTPException(status_code=401, detail="Token is not active")
        
        user_id = token_info.get("sub")  # Subject claim contains user ID
        if not user_id:
            raise HTTPException(status_code=401, detail="User ID not found in token")
        
        return user_id
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")


@router.get("/authorize/{provider}")
async def authorize_provider(
    provider: str,
    request: Request,
    user_id: str = Depends(get_current_user_id)
):
    """
    Initiate OAuth flow for a provider.
    
    Args:
        provider: Provider name ('microsoft')
        user_id: Current user ID (from token)
        
    Returns:
        Redirect to provider's authorization URL
    """
    if provider != "microsoft":
        raise HTTPException(status_code=400, detail=f"Unsupported provider: {provider}")
    
    # Generate CSRF state token
    state = secrets.token_urlsafe(32)
    oauth_states[state] = {
        'user_id': user_id,
        'provider': provider
    }
    
    # Build Microsoft authorization URL
    client_id = os.getenv("MICROSOFT_CLIENT_ID")
    tenant_id = os.getenv("MICROSOFT_TENANT_ID")
    redirect_uri = os.getenv("OAUTH_REDIRECT_URI", "http://localhost:8000/oauth/callback/microsoft")
    
    if not all([client_id, tenant_id]):
        raise HTTPException(status_code=500, detail="Microsoft OAuth not configured")
    
    # Request Microsoft Graph scopes
    scopes = [
        "https://graph.microsoft.com/Files.ReadWrite.All",
        "https://graph.microsoft.com/Chat.Read",
        "offline_access"
    ]
    scope_str = " ".join(scopes)
    
    auth_url = (
        f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/authorize"
        f"?client_id={client_id}"
        f"&response_type=code"
        f"&redirect_uri={redirect_uri}"
        f"&scope={scope_str}"
        f"&state={state}"
        f"&response_mode=query"
    )
    
    return RedirectResponse(url=auth_url)


@router.get("/callback/{provider}")
async def oauth_callback(
    provider: str,
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None),
    error_description: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Handle OAuth callback from provider.
    
    Args:
        provider: Provider name
        code: Authorization code
        state: CSRF state token
        error: Error code (if authorization failed)
        error_description: Error description
        db: Database session
        
    Returns:
        Redirect to frontend with success/error
    """
    # Check for errors
    if error:
        error_msg = error_description or error
        return RedirectResponse(url=f"http://localhost/?oauth_error={error_msg}")
    
    # Validate state
    if not state or state not in oauth_states:
        raise HTTPException(status_code=400, detail="Invalid or missing state parameter")
    
    state_data = oauth_states.pop(state)
    user_id = state_data['user_id']
    
    if provider != state_data['provider']:
        raise HTTPException(status_code=400, detail="Provider mismatch")
    
    if not code:
        raise HTTPException(status_code=400, detail="Missing authorization code")
    
    # Exchange code for tokens
    if provider == "microsoft":
        tokens = await exchange_microsoft_code(code)
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported provider: {provider}")
    
    if not tokens:
        return RedirectResponse(url="http://localhost/?oauth_error=token_exchange_failed")
    
    # Store tokens
    token_service = TokenService(db)
    token_service.store_user_token(
        user_id=user_id,
        provider=provider,
        access_token=tokens['access_token'],
        refresh_token=tokens.get('refresh_token'),
        expires_in=tokens.get('expires_in'),
        scope=tokens.get('scope', '')
    )
    
    # Redirect to frontend with success
    return RedirectResponse(url=f"http://localhost/?oauth_success={provider}")


async def exchange_microsoft_code(code: str) -> Optional[dict]:
    """
    Exchange Microsoft authorization code for tokens.
    
    Args:
        code: Authorization code
        
    Returns:
        Token response dict or None
    """
    client_id = os.getenv("MICROSOFT_CLIENT_ID")
    client_secret = os.getenv("MICROSOFT_CLIENT_SECRET")
    tenant_id = os.getenv("MICROSOFT_TENANT_ID")
    redirect_uri = os.getenv("OAUTH_REDIRECT_URI", "http://localhost:8000/oauth/callback/microsoft")
    
    token_url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"
    
    data = {
        'client_id': client_id,
        'client_secret': client_secret,
        'code': code,
        'redirect_uri': redirect_uri,
        'grant_type': 'authorization_code',
        'scope': 'https://graph.microsoft.com/.default offline_access'
    }
    
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(token_url, data=data, timeout=10)
            response.raise_for_status()
            return response.json()
    except Exception as e:
        print(f"Error exchanging Microsoft code: {e}")
        return None


@router.get("/status/{provider}")
async def check_oauth_status(
    provider: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db)
):
    """
    Check if user has authorized a provider.
    
    Args:
        provider: Provider name
        user_id: Current user ID
        db: Database session
        
    Returns:
        Dict with authorization status
    """
    token_service = TokenService(db)
    is_authorized = token_service.check_authorization(user_id, provider)
    
    return {
        'provider': provider,
        'authorized': is_authorized
    }


@router.delete("/revoke/{provider}")
async def revoke_authorization(
    provider: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db)
):
    """
    Revoke user's authorization for a provider.
    
    Args:
        provider: Provider name
        user_id: Current user ID
        db: Database session
        
    Returns:
        Success message
    """
    token_service = TokenService(db)
    success = token_service.revoke_token(user_id, provider)
    
    if not success:
        raise HTTPException(status_code=404, detail=f"No authorization found for {provider}")
    
    return {
        'message': f'Successfully revoked authorization for {provider}',
        'provider': provider
    }


@router.get("/providers")
async def get_authorized_providers(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db)
):
    """
    Get list of providers user has authorized.
    
    Args:
        user_id: Current user ID
        db: Database session
        
    Returns:
        List of provider names
    """
    token_service = TokenService(db)
    providers = token_service.get_authorized_providers(user_id)
    
    return {
        'providers': providers
    }
