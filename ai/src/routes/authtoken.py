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

    ui_client_id = os.getenv("KEYCLOAK_UI_CLIENT_ID", "mindstate-ui")
    ui_client_secret = os.getenv("KEYCLOAK_UI_CLIENT_SECRET", "")

    data = {
        "grant_type": "authorization_code",
        "client_id": ui_client_id,
        "code": req.code,
        "redirect_uri": req.redirect_uri,
        "code_verifier": req.code_verifier,
    }

    if ui_client_secret:
        data["client_secret"] = ui_client_secret

    return await _proxy_token_request(data)


@router.post("/refresh-token")
async def refresh_token(req: RefreshTokenRequest):
    ui_client_id = os.getenv("KEYCLOAK_UI_CLIENT_ID", "mindstate-ui")
    ui_client_secret = os.getenv("KEYCLOAK_UI_CLIENT_SECRET", "")

    data = {
        "grant_type": "refresh_token",
        "client_id": ui_client_id,
        "refresh_token": req.refresh_token,
    }

    if ui_client_secret:
        data["client_secret"] = ui_client_secret

    return await _proxy_token_request(data)