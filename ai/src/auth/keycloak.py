import os
from jose import jwt, JWTError
from keycloak import KeycloakOpenID
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import requests

from ai.src.utils.logger import log

# 🔐 Keycloak config
KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")               # http://localhost:8080
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")           # mindstate
KEYCLOAK_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")   # mindstate-ai
KEYCLOAK_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")

ALGORITHM = "RS256"

keycloak_openid = KeycloakOpenID(
    server_url=KEYCLOAK_URL,
    realm_name=KEYCLOAK_REALM,
    client_id=KEYCLOAK_CLIENT_ID,
    client_secret_key=KEYCLOAK_CLIENT_SECRET,
)

security = HTTPBearer()

_jwks_cache = None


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
