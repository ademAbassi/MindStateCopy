"""Security helpers — JWT, OTP challenge, step-up auth policy."""
from __future__ import annotations
import time
import secrets
from datetime import datetime, timedelta, timezone
import jwt as pyjwt
from jwt import PyJWTError

from ..config import settings


def create_access_token(user_id: str, session_id: str, extra: dict | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "sid": session_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
        **(extra or {}),
    }
    token = pyjwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    # PyJWT 2.x returns str directly; older versions returned bytes
    if isinstance(token, bytes):
        token = token.decode("utf-8")
    return token


def decode_token(token: str) -> dict:
    try:
        return pyjwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except PyJWTError as e:
        raise ValueError(f"Invalid token: {e}")


# Step-up authentication policy: which tool calls require fresh OTP?
STEP_UP_TOOLS = {
    "transfer_money": {"always": True, "reason": "Virement bancaire"},
    "confirm_transfer": {"always": True, "reason": "Confirmation virement"},
    "block_card": {"always": True, "reason": "Blocage de carte"},
    "pay_bill": {"threshold": 200, "reason": "Paiement facture > 200 TND"},
    "apply_loan": {"always": True, "reason": "Demande de crédit"},
}


def requires_step_up(tool_name: str, args: dict | None = None) -> tuple[bool, str | None]:
    policy = STEP_UP_TOOLS.get(tool_name)
    if not policy:
        return False, None
    if policy.get("always"):
        return True, policy["reason"]
    threshold = policy.get("threshold")
    if threshold and args and args.get("amount", 0) >= threshold:
        return True, policy["reason"]
    return False, None


# Simple in-memory OTP challenge store
class OTPChallenges:
    def __init__(self) -> None:
        self._store: dict[str, dict] = {}

    def issue(self, user_id: str, purpose: str) -> str:
        ref = f"chg_{secrets.token_hex(6)}"
        self._store[ref] = {
            "user_id": user_id,
            "purpose": purpose,
            "created_at": time.time(),
            "expires_at": time.time() + 300,
            "attempts": 0,
        }
        return ref

    def verify(self, ref: str, code: str, expected_code: str) -> bool:
        entry = self._store.get(ref)
        if not entry:
            return False
        if time.time() > entry["expires_at"]:
            del self._store[ref]
            return False
        entry["attempts"] += 1
        if entry["attempts"] > 3:
            del self._store[ref]
            return False
        if code == expected_code:
            del self._store[ref]
            return True
        return False


otp_challenges = OTPChallenges()
