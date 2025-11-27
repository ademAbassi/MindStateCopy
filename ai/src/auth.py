# ai/src/auth.py

from __future__ import annotations
import os
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv

import requests
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError

# ==============================
# Load .env (correct parent path)
# ==============================
env_path = Path(__file__).resolve().parents[3] / ".env"
print("🔎 Loading .env from:", env_path)
load_dotenv(env_path)

# ==============================
# UNIFIED CONFIG
# ==============================
KEYCLOAK_URL = os.getenv("KEYCLOAK_BASE_URL")  # use only ONE variable
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM", "mindstate")
KEYCLOAK_AUDIENCE = os.getenv("KEYCLOAK_AUDIENCE", "mindstate-ai")

KC_CLIENT_ID = os.getenv("KC_ADMIN_CLIENT_ID")
KC_CLIENT_SECRET = os.getenv("KC_ADMIN_CLIENT_SECRET")

print("🔑 KEYCLOAK_URL =", KEYCLOAK_URL)
print("🔑 KC_CLIENT_ID =", KC_CLIENT_ID)
print("🔑 KC_CLIENT_SECRET =", KC_CLIENT_SECRET)

if not KEYCLOAK_URL or not KEYCLOAK_REALM:
    raise RuntimeError("Missing KEYCLOAK_BASE_URL or KEYCLOAK_REALM")

security = HTTPBearer()

# ==============================
# PUBLIC KEY (JWKS)
# ==============================
@lru_cache
def get_jwks():
    jwks_url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/certs"
    resp = requests.get(jwks_url, timeout=5)
    resp.raise_for_status()
    return resp.json()

def get_public_key_for_token(token: str) -> str:
    header = jwt.get_unverified_header(token)
    kid = header.get("kid")

    if not kid:
        raise HTTPException(status_code=401, detail="Invalid token header")

    jwks = get_jwks()

    for key in jwks["keys"]:
        if key.get("kid") == kid:
            cert = key["x5c"][0]
            return f"-----BEGIN CERTIFICATE-----\n{cert}\n-----END CERTIFICATE-----\n"

    raise HTTPException(status_code=401, detail="Public key not found")

# ==============================
# Current User (Token decode)
# ==============================
class CurrentUser:
    def __init__(self, sub: str, email: str | None, roles: list[str]):
        self.sub = sub
        self.email = email
        self.roles = roles

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials

    public_key = get_public_key_for_token(token)

    try:
        payload = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            audience=KEYCLOAK_AUDIENCE,
            options={"verify_aud": True},
        )
    except JWTError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")

    return CurrentUser(
        sub=payload.get("sub"),
        email=payload.get("email"),
        roles=payload.get("realm_access", {}).get("roles", []),
    )
