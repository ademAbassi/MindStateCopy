import os
from jose import jwt, JWTError
from keycloak import KeycloakOpenID
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import requests

from ...utils.logger import log

# 🔐 Keycloak config
KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")               # http://localhost:8080
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")           # mindstate
KEYCLOAK_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")   # mindstate-ai
KEYCLOAK_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")

ALGORITHM = "RS256"

keycloak_openid = KeycloakOpenID(
    server_url=KEYCLOAK_URL,
    realm_name=KEYCLOAK_REALM,
    client_id=KEYCLOAK_CLIENT_ID,
    client_secret_key=KEYCLOAK_CLIENT_SECRET,
)

security = HTTPBearer()

_jwks_cache = None


def get_azure_token(
    keycloak_token: str
):
    url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token"

    data = {
        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
        "subject_token": keycloak_token,
        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "client_id": KEYCLOAK_CLIENT_ID,
        "client_secret": KEYCLOAK_CLIENT_SECRET,
        "requested_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "audience": MICROSOFT_CLIENT_ID,
        "scope": "openid profile email offline_access https://graph.microsoft.com/.default"
    }

    r = requests.post(url, data=data)
    r.raise_for_status()
    return r.json()


def refresh_azure_token(
    refresh_token: str,
    tenant_id: str,
    client_id: str,
    client_secret: str
):
    url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"

    data = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
        "client_secret": client_secret,
        "scope": "https://graph.microsoft.com/.default offline_access"
    }

    r = requests.post(url, data=data)
    r.raise_for_status()
    return r.json()


def get_jwks():
    global _jwks_cache
    if _jwks_cache:
        return _jwks_cache

    url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/certs"
    resp = requests.get(url, timeout=5)

    if resp.status_code != 200:
        raise HTTPException(status_code=503, detail="Unable to fetch JWKS")

    _jwks_cache = resp.json()
    return _jwks_cache


def get_current_token(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    token = credentials.credentials

    try:
        jwks = get_jwks()
        claims = jwt.decode(
            token,
            jwks,
            algorithms=[ALGORITHM],
            audience=KEYCLOAK_CLIENT_ID,
            options={"verify_at_hash": False},
        )

        log.info("token: %s", token)
        log.info("claims: %s", claims)

        return claims

    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
