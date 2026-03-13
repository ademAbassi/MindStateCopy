from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import httpx
import os

router = APIRouter(prefix="/auth")

class TokenExchangeRequest(BaseModel):
    code: str
    code_verifier: str
    redirect_uri: str = "mindstate://callback"


class RefreshTokenRequest(BaseModel):
    refresh_token: str


def _allowed_redirect_uris() -> set[str]:
    configured = os.getenv("KEYCLOAK_ALLOWED_REDIRECT_URIS", "")
    defaults = {"mindstate://callback"}
    if not configured.strip():
        return defaults
    return {item.strip() for item in configured.split(",") if item.strip()} | defaults


def _keycloak_token_url() -> str:
    keycloak_base = os.getenv("KEYCLOAK_URL")
    keycloak_realm = os.getenv("KEYCLOAK_REALM")

    if not keycloak_base:
        raise HTTPException(status_code=500, detail="KEYCLOAK_URL is not configured")
    if not keycloak_realm:
        raise HTTPException(status_code=500, detail="KEYCLOAK_REALM is not configured")

    return f"{keycloak_base}/realms/{keycloak_realm}/protocol/openid-connect/token"


async def _proxy_token_request(data: dict):
    token_url = _keycloak_token_url()

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(token_url, data=data, timeout=10)
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

@router.post("/token-exchange")
async def exchange_token(req: TokenExchangeRequest):
    if req.redirect_uri not in _allowed_redirect_uris():
        raise HTTPException(status_code=400, detail="redirect_uri is not allowed")

    data = {
        "grant_type": "authorization_code",
        "client_id": os.getenv("KEYCLOAK_MOBILE_CLIENT_ID", "mindstate-ui"),
        "code": req.code,
        "redirect_uri": req.redirect_uri,
        "code_verifier": req.code_verifier,
    }

    return await _proxy_token_request(data)


@router.post("/refresh-token")
async def refresh_token(req: RefreshTokenRequest):
    data = {
        "grant_type": "refresh_token",
        "client_id": os.getenv("KEYCLOAK_MOBILE_CLIENT_ID", "mindstate-ui"),
        "refresh_token": req.refresh_token,
    }

    return await _proxy_token_request(data)