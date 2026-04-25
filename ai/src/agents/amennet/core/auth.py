"""Authentication — login + OTP + JWT issuance. Demo mode."""
from __future__ import annotations
import secrets
import time
from fastapi import Depends, HTTPException, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..config import settings
from ..core.security import create_access_token, decode_token
from ..core.audit import audit_log
from ..banking import _load


security_scheme = HTTPBearer(auto_error=False)


class LoginError(Exception):
    pass


class AuthService:
    """Demo authentication. Prod: delegate to Keycloak / bank IAM."""

    def __init__(self) -> None:
        self._users = _load("users.json")
        self._otp_pending: dict[str, dict] = {}

    def start_login(self, user_id: str, password: str) -> dict:
        user = self._users.get(user_id)
        if not user:
            raise LoginError("Identifiants invalides")
        # Demo: accept any password for known users (real: bcrypt.verify)
        challenge = f"auth_{secrets.token_hex(8)}"
        self._otp_pending[challenge] = {
            "user_id": user_id,
            "created_at": time.time(),
            "expires_at": time.time() + 300,
        }
        return {
            "challenge_ref": challenge,
            "otp_sent_to": user["phone"][:6] + "****" + user["phone"][-3:],
            "expires_in_seconds": 300,
        }

    def verify_otp(self, challenge_ref: str, otp_code: str) -> dict:
        pending = self._otp_pending.get(challenge_ref)
        if not pending or time.time() > pending["expires_at"]:
            raise LoginError("Défi expiré ou invalide")
        if otp_code != settings.otp_demo_code:
            raise LoginError("Code OTP incorrect")

        user_id = pending["user_id"]
        user = self._users[user_id]
        session_id = f"sess_{secrets.token_hex(8)}"
        token = create_access_token(user_id, session_id)

        del self._otp_pending[challenge_ref]
        audit_log.log(user_id, session_id, "login.success", {"method": "password+otp"})

        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": settings.jwt_expire_minutes * 60,
            "user": {
                "user_id": user["user_id"],
                "full_name": user["full_name"],
                "language_pref": user.get("language_pref", "fr"),
            },
            "session_id": session_id,
        }


auth_service = AuthService()


async def require_user(creds: HTTPAuthorizationCredentials = Depends(security_scheme)) -> dict:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token manquant")
    try:
        payload = decode_token(creds.credentials)
    except ValueError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(e))
    return {"user_id": payload["sub"], "session_id": payload["sid"]}


async def require_user_flex(
    request: Request,
    creds: HTTPAuthorizationCredentials = Depends(security_scheme),
    token: str | None = Query(default=None, description="JWT for direct <a href> downloads"),
) -> dict:
    """Auth that accepts either an Authorization header OR a ?token= query param.

    Used by file download endpoints — the browser cannot attach custom headers
    when navigating to <a href> links, so we fall back to a query param. Both
    paths still go through the same demo JWT validation.
    """
    raw_token: str | None = None
    if creds and creds.credentials:
        raw_token = creds.credentials
    elif token:
        raw_token = token

    if not raw_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token manquant")
    try:
        payload = decode_token(raw_token)
    except ValueError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(e))
    return {"user_id": payload["sub"], "session_id": payload["sid"]}
