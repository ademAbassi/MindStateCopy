from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import httpx
import os

router = APIRouter(prefix="/auth")

class TokenExchangeRequest(BaseModel):
    code: str
    code_verifier: str
    redirect_uri: str
    client_id: str = "mindstate-ui"  # Public client, no secret needed (uses PKCE)

@router.post("/token-exchange")
async def exchange_token(req: TokenExchangeRequest):
    keycloak_base = os.getenv("KEYCLOAK_URL")
    token_url = f"{keycloak_base}/realms/{os.getenv('KEYCLOAK_REALM')}/protocol/openid-connect/token"

    # For public clients (mindstate-ui), we DON'T send client_secret
    # PKCE code_verifier is the security mechanism
    data = {
        "grant_type": "authorization_code",
        "client_id": req.client_id,  # mindstate-ui (public client)
        # NO client_secret for public clients!
        "code": req.code,
        "redirect_uri": req.redirect_uri,
        "code_verifier": req.code_verifier,
    }

    # Log the request details (hide sensitive data)
    print(f"[TOKEN-EXCHANGE] URL: {token_url}")
    print(f"[TOKEN-EXCHANGE] client_id: {req.client_id}")
    print(f"[TOKEN-EXCHANGE] redirect_uri: {req.redirect_uri}")
    print(f"[TOKEN-EXCHANGE] code: {req.code[:20]}...")
    print(f"[TOKEN-EXCHANGE] code_verifier: {req.code_verifier[:20]}...")
    print(f"[TOKEN-EXCHANGE] using public client (no client_secret)")

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(token_url, data=data, timeout=10)
            print(f"[TOKEN-EXCHANGE] Response status: {resp.status_code}")
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as e:
            print(f"[TOKEN-EXCHANGE] ERROR: {e.response.status_code} - {e.response.text}")
            raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
        except Exception as e:
            print(f"[TOKEN-EXCHANGE] EXCEPTION: {str(e)}")
            raise HTTPException(status_code=500, detail=str(e))


class TokenRefreshRequest(BaseModel):
    refresh_token: str
    client_id: str = "mindstate-ui"  # Public client, same as token exchange

@router.post("/token-refresh")
async def refresh_token(req: TokenRefreshRequest):
    keycloak_base = os.getenv("KEYCLOAK_URL")
    token_url = f"{keycloak_base}/realms/{os.getenv('KEYCLOAK_REALM')}/protocol/openid-connect/token"

    # For public clients (mindstate-ui), we DON'T send client_secret
    # The refresh_token itself provides the security
    data = {
        "grant_type": "refresh_token",
        "client_id": req.client_id,  # mindstate-ui (public client)
        # NO client_secret for public clients!
        "refresh_token": req.refresh_token,
    }

    print(f"[TOKEN-REFRESH] URL: {token_url}")
    print(f"[TOKEN-REFRESH] client_id: {req.client_id}")
    print(f"[TOKEN-REFRESH] using public client (no client_secret)")

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(token_url, data=data, timeout=10)
            print(f"[TOKEN-REFRESH] Response status: {resp.status_code}")
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as e:
            print(f"[TOKEN-REFRESH] ERROR: {e.response.status_code} - {e.response.text}")
            raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
        except Exception as e:
            print(f"[TOKEN-REFRESH] EXCEPTION: {str(e)}")
            raise HTTPException(status_code=500, detail=str(e))
