# ai/src/auth.py

from __future__ import annotations

import os
from functools import lru_cache

import requests
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from pathlib import Path
from dotenv import load_dotenv
# ==== CONFIG (adapt env names to your setup) ====

env_path = Path(__file__).resolve().parents[3] / ".env"

print("🔎 Loading .env from:", env_path)

load_dotenv(env_path)

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL", "http://localhost:8080")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM", "mindstate")
KEYCLOAK_AUDIENCE = os.getenv("KEYCLOAK_AUDIENCE", "mindstate-ui")

print("🔑 Loaded KEYCLOAK_URL =", KEYCLOAK_URL)
if not KEYCLOAK_URL or not KEYCLOAK_REALM:
    raise RuntimeError("KEYCLOAK_URL and KEYCLOAK_REALM must be set")

security = HTTPBearer()  # reads Authorization: Bearer <token> header


# ==== HELPERS TO GET KEYCLOAK PUBLIC KEY (JWKS) ====


@lru_cache
def get_jwks():
    """Fetch Keycloak JWKS (public keys) once and cache."""
    jwks_url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/certs"
    resp = requests.get(jwks_url, timeout=5)
    resp.raise_for_status()
    return resp.json()


def get_public_key_for_token(token: str) -> str:
    """Extract the correct public key from JWKS for this token."""
    unverified_header = jwt.get_unverified_header(token)
    kid = unverified_header.get("kid")
    if not kid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token header: no kid",
        )

    jwks = get_jwks()
    for key in jwks["keys"]:
        if key.get("kid") == kid:
            # Build PEM from x5c certificate
            x5c = key.get("x5c")
            if not x5c:
                continue
            cert = x5c[0]
            pem = "-----BEGIN CERTIFICATE-----\n" + cert + "\n-----END CERTIFICATE-----\n"
            return pem

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Public key not found for token",
    )


# ==== MODEL FOR CURRENT USER ====


class CurrentUser:
    def __init__(self, sub: str, email: str | None, roles: list[str]):
        self.sub = sub
        self.email = email
        self.roles = roles


# ==== MAIN DEPENDENCY ====


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> CurrentUser:
    token = credentials.credentials

    try:
        public_key = get_public_key_for_token(token)

        payload = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            audience=KEYCLOAK_AUDIENCE,
            options={"verify_aud": bool(KEYCLOAK_AUDIENCE)},
        )
    except JWTError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {e}",
        )

    sub = payload.get("sub")
    email = payload.get("email")
    roles = payload.get("realm_access", {}).get("roles", [])

    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject",
        )

    return CurrentUser(sub=sub, email=email, roles=roles)
