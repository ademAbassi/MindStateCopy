from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import httpx
import os

router = APIRouter(prefix="/auth")

class TokenExchangeRequest(BaseModel):
    code: str
    code_verifier: str
    redirect_uri: str = os.getenv("VITE_REDIRECT_URI")  # Default redirect URI from env

@router.post("/token-exchange")
async def exchange_token(req: TokenExchangeRequest):
    keycloak_base = os.getenv("KEYCLOAK_URL")  # http://keycloak:8080 or https://auth.yourdomain.com
    token_url = f"{keycloak_base}/realms/{os.getenv('KEYCLOAK_REALM')}/protocol/openid-connect/token"

    data = {
        "grant_type": "authorization_code",
        "client_id": os.getenv("KEYCLOAK_CLIENT_ID"),  # or from env / request
        "code": req.code,
        "redirect_uri": req.redirect_uri,
        "code_verifier": req.code_verifier,
    }

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.post(token_url, data=data, timeout=10)
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail=e.response.text)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))