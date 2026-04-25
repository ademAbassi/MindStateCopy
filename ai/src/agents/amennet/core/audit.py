"""Audit trail — append-only log for compliance (BCT, RGPD).

Prod: ship events to Kafka → data lake. Here: in-memory ring + stdout.
"""
from __future__ import annotations
import json
import logging
import time
from collections import deque
from typing import Any

logger = logging.getLogger("audit")


class AuditLog:
    def __init__(self, max_events: int = 10000) -> None:
        self._events: deque[dict] = deque(maxlen=max_events)

    def log(
        self,
        user_id: str,
        session_id: str,
        event_type: str,
        payload: dict[str, Any],
        status: str = "success",
        ip: str | None = None,
        device: str | None = None,
    ) -> dict:
        event = {
            "event_id": f"evt_{int(time.time() * 1000)}_{len(self._events)}",
            "ts": time.time(),
            "user_id": user_id,
            "session_id": session_id,
            "event_type": event_type,
            "status": status,
            "ip": ip,
            "device": device,
            "payload": _redact(payload),
        }
        self._events.append(event)
        logger.info(f"AUDIT {json.dumps(event, default=str, ensure_ascii=False)}")
        return event

    def recent(self, limit: int = 50, user_id: str | None = None) -> list[dict]:
        events = list(self._events)
        if user_id:
            events = [e for e in events if e["user_id"] == user_id]
        return list(reversed(events))[:limit]


def _redact(payload: dict[str, Any]) -> dict[str, Any]:
    """Strip or mask PII before persistence."""
    SENSITIVE_KEYS = {"password", "otp", "otp_code", "cin", "pan", "cvv", "pin"}
    MASK_KEYS = {"iban", "phone", "email", "card_number"}
    out: dict[str, Any] = {}
    for k, v in payload.items():
        if k in SENSITIVE_KEYS:
            out[k] = "***REDACTED***"
        elif k in MASK_KEYS and isinstance(v, str):
            out[k] = _mask(v)
        elif isinstance(v, dict):
            out[k] = _redact(v)
        elif isinstance(v, list):
            out[k] = [_redact(x) if isinstance(x, dict) else x for x in v]
        else:
            out[k] = v
    return out


def _mask(s: str) -> str:
    if not s or len(s) <= 4:
        return "****"
    return s[:2] + "*" * (len(s) - 4) + s[-2:]


audit_log = AuditLog()
