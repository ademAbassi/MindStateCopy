from fastapi import Request, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware
import requests
import os
import threading
import base64
import json
from collections import OrderedDict
from datetime import datetime, timezone

from ai.src.data.db import get_db
from ai.src.debug import debug_request
from ai.src.platform_core.db.models import UserModel
from ai.src.utils import log
from ai.src.utils.signed_urls import verify_signed_url

# ── Login notification helpers ────────────────────────────────────────────

# Bounded cache of seen session_states (max 10k entries)
_seen_sessions: OrderedDict = OrderedDict()
_SESSIONS_MAX = 10_000
_sessions_lock = threading.Lock()


def _session_is_new(session_id: str) -> bool:
    """Returns True and registers the session if it hasn't been seen before."""
    with _sessions_lock:
        if session_id in _seen_sessions:
            return False
        _seen_sessions[session_id] = True
        if len(_seen_sessions) > _SESSIONS_MAX:
            _seen_sessions.popitem(last=False)
        return True


def _send_login_notification(email: str, name: str, ip: str) -> None:
    """Sends a login notification email via Microsoft Graph (runs in background thread)."""
    tenant  = os.getenv("MICROSOFT_TENANT_ID")
    client  = os.getenv("MICROSOFT_CLIENT_ID")
    secret  = os.getenv("MICROSOFT_CLIENT_SECRET")
    sender  = os.getenv("SENDER_EMAIL", "dev@mindstate.tech")

    now_str = datetime.now(timezone.utc).strftime("%d/%m/%Y &agrave; %H:%M UTC")

    html = f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:#f4f3ff;font-family:'DM Sans',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:28px;font-weight:800;color:#ffffff;letter-spacing:-1px;font-family:'Syne',Arial,sans-serif;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </div>
      <div style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:3px;margin-top:5px;font-family:'DM Sans',Arial,sans-serif;">
        by Mindstate AI
      </div>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:14px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
        <tr><td style="padding:36px 36px 28px;">

          <table cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
            <tr><td style="background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;padding:12px 16px;">
              <span style="font-size:20px;font-weight:900;color:#0d0122;font-family:Arial,sans-serif;">
                Nouvelle connexion d&eacute;tect&eacute;e
              </span>
            </td></tr>
          </table>

          <p style="font-size:14px;color:#6b7280;margin:0 0 24px 0;line-height:1.6;font-family:Arial,sans-serif;">
            Bonjour <strong>{name}</strong>, une connexion &agrave; votre compte Intelligo! vient d&apos;&ecirc;tre enregistr&eacute;e.
          </p>

          <table cellpadding="0" cellspacing="0" width="100%" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:22px;">
            <tr>
              <td style="padding:12px 16px;font-size:12px;font-weight:600;color:#6b7280;width:130px;border-bottom:1px solid #e5e7eb;font-family:Arial,sans-serif;">Date &amp; heure</td>
              <td style="padding:12px 16px;font-size:14px;font-weight:600;color:#0d0122;border-bottom:1px solid #e5e7eb;font-family:Arial,sans-serif;">{now_str}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px;font-size:12px;font-weight:600;color:#6b7280;font-family:Arial,sans-serif;">Adresse IP</td>
              <td style="padding:12px 16px;font-size:14px;font-weight:600;color:#0d0122;font-family:monospace;">{ip}</td>
            </tr>
          </table>

          <table cellpadding="0" cellspacing="0" width="100%" style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:10px;margin-bottom:26px;">
            <tr><td style="padding:14px 16px;">
              <p style="font-size:13px;color:#92400e;margin:0;line-height:1.6;font-family:Arial,sans-serif;">
                <strong>Ce n&apos;&eacute;tait pas vous&nbsp;?</strong>
                Changez imm&eacute;diatement votre mot de passe ou contactez
                <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-weight:600;">support@mindstate.tech</a>
              </p>
            </td></tr>
          </table>

          <table cellpadding="0" cellspacing="0" width="100%">
            <tr><td align="center">
              <a href="https://ai.mindstate.tech"
                 style="display:inline-block;background:#0d0122;color:#ffffff;font-size:14px;font-weight:700;
                        text-decoration:none;padding:13px 32px;border-radius:10px;font-family:Arial,sans-serif;">
                Acc&eacute;der &agrave; la plateforme
              </a>
            </td></tr>
          </table>

        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:16px 36px;text-align:center;">
          <p style="font-size:11px;color:#9ca3af;margin:0;line-height:1.6;font-family:Arial,sans-serif;">
            Cet e-mail est envoy&eacute; automatiquement pour votre s&eacute;curit&eacute;.<br/>
            &copy; 2026 Mindstate SARL &mdash; Intelligo!
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""

    try:
        token_resp = requests.post(
            f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
            data={
                "client_id": client,
                "client_secret": secret,
                "scope": "https://graph.microsoft.com/.default",
                "grant_type": "client_credentials",
            },
            timeout=10,
        )
        token_resp.raise_for_status()
        access_token = token_resp.json()["access_token"]

        requests.post(
            f"https://graph.microsoft.com/v1.0/users/{sender}/sendMail",
            headers={"Authorization": f"Bearer {access_token}"},
            json={
                "message": {
                    "subject": "🔐 Nouvelle connexion à votre compte Intelligo!",
                    "body": {"contentType": "HTML", "content": html},
                    "toRecipients": [{"emailAddress": {"address": email}}],
                }
            },
            timeout=15,
        )
    except Exception as e:
        log.warning(f"[login-notif] email failed for {email}: {e}")


def _decode_jwt_payload(token: str) -> dict:
    """Decode JWT payload without signature verification.

    Security note: token validity is checked against Keycloak userinfo endpoint
    before these claims are trusted.
    """
    try:
        parts = token.split(".")
        if len(parts) < 2:
            return {}
        payload = parts[1]
        payload += "=" * (-len(payload) % 4)
        decoded = base64.urlsafe_b64decode(payload.encode("utf-8")).decode("utf-8")
        return json.loads(decoded)
    except Exception:
        return {}


WHITELIST = [
    "/docs",
    "/openapi.json",
    "/health",
    "/ai/api/finance-agent/v2/reports/",  # Finance report PDFs — public permanent links
    "/ai/auth/microsoft/callback",         # Microsoft OAuth callback — no auth required
    "/ai/registration/notify",             # SaaS signup — called from static payment page (no auth token)
    "/ai/registration/activate",           # Activation link from admin email
    "/ai/public-trial/",                    # Public login-page trial chat — limited server-side to $0.20/session
    "/ai/api/amennet/",                    # Amennet (Beta) — uses its own demo JWT auth (CLT-AMEN-001 / 123456)
    "/ai/static/",                         # Public branding assets (logos for email templates) — non-sensitive
    "/ai/images/",                         # AI-generated images (OpenAI gpt-image-1) — <img> tags can't carry auth, filenames are UUIDs
    "/ai/documents/download/",             # Generated docs (DOCX/PDF/XLSX/CSV) — filenames are UUID-suffixed, browser-direct download
    "/ai/triggers/",                       # Public webhook triggers — auth is the unguessable token, optional HMAC via X-Signature
]
#open this links expire when you try to open it in browser it related to the signed url that we generate for the report and chart, these links are protected by signature and expiration time .
SIGNED_URL_PATHS = [
    "/ai/insight/generated_report.pdf",
    "/ai/insight/generated_swot.html",
    "/ai/insight/generated_chart.html",
    "/ai/insight/generated_chart.png",
]

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")
INTROSPECT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
INTROSPECT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")


class KeycloakIntrospectionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        #debug_request(request)

        # OPTIONS always allowed
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path

        # Whitelisted paths
        if any(path.startswith(w) for w in WHITELIST):
            return await call_next(request)

        # Profile image proxy — public on purpose: <img> tags can't carry
        # auth headers and profile images are non-sensitive.
        # Matches GET /ai/users/{id}/image (and ignores query strings).
        if (
            request.method == "GET"
            and path.startswith("/ai/users/")
            and path.endswith("/image")
        ):
            return await call_next(request)

        # Client branding assets (logo / icon) — public for the same reason:
        # <img> tags in the sidebar can't attach a Bearer token. The
        # filenames are UUID-suffixed in MinIO so they're not enumerable.
        if (
            request.method == "GET"
            and path.startswith("/ai/clients/")
            and (path.endswith("/logo") or path.endswith("/icon"))
        ):
            return await call_next(request)

        # Signed URLs (skip ABAC + auth)
        if path in SIGNED_URL_PATHS:
            conversation_id = request.query_params.get("conversation_id")
            expires = request.query_params.get("expires")
            signature = request.query_params.get("sig")

            if conversation_id and expires and signature:
                if verify_signed_url(conversation_id, expires, signature):
                    return await call_next(request)

                return JSONResponse(
                    {"detail": "Invalid or expired signed URL"},
                    status_code=403
                )

        # Bearer token required
        auth = request.headers.get("Authorization")
        if not auth or not auth.startswith("Bearer "):
            return JSONResponse(
                {"detail": "Missing Bearer token"},
                status_code=401
            )

        token = auth.split(" ", 1)[1]

        introspect_url = (
            f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}"
            f"/protocol/openid-connect/token/introspect"
        )

        # ── Token introspection with retry ──────────────────────────────
        resp = None
        for _attempt in range(2):
            try:
                resp = requests.post(
                    introspect_url,
                    data={"token": token},
                    auth=(INTROSPECT_ID, INTROSPECT_SECRET),
                    timeout=5,
                )
                break
            except Exception as e:
                log.error(
                    "[AUTH] Introspection request failed (attempt %d): %s — url=%s",
                    _attempt + 1, e, introspect_url,
                )

        if resp is None:
            log.error("[AUTH] Introspection unreachable after retries for path=%s", path)
            return JSONResponse(
                {"detail": "Keycloak introspection unreachable"},
                status_code=503,
            )

        if resp.status_code == 200:
            data = resp.json()
        else:
            log.warning(
                "[AUTH] Introspection returned status=%s for path=%s, trying userinfo fallback",
                resp.status_code, path,
            )
            # Fallback: userinfo validates the bearer token directly
            userinfo_url = (
                f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}"
                f"/protocol/openid-connect/userinfo"
            )
            try:
                userinfo_resp = requests.get(
                    userinfo_url,
                    headers={"Authorization": f"Bearer {token}"},
                    timeout=5,
                )
            except Exception as e:
                log.error("[AUTH] Userinfo also failed: %s", e)
                return JSONResponse(
                    {"detail": f"Introspection failed and userinfo error: {str(e)}"},
                    status_code=503,
                )

            if userinfo_resp.status_code != 200:
                log.warning(
                    "[AUTH] Userinfo returned status=%s for path=%s",
                    userinfo_resp.status_code, path,
                )
                return JSONResponse(
                    {"detail": "Introspection failed"},
                    status_code=401,
                )

            token_claims = _decode_jwt_payload(token)
            userinfo_claims = userinfo_resp.json()
            data = {**token_claims, **userinfo_claims, "active": True}
            log.warning(
                "[AUTH] Used userinfo fallback for path=%s (introspect status=%s)",
                path, resp.status_code,
            )

        if not data.get("active"):
            token_claims = _decode_jwt_payload(token)
            log.warning(
                "[AUTH] Token inactive for user=%s email=%s path=%s — exp=%s",
                token_claims.get("sub", "?"),
                token_claims.get("email", "?"),
                path,
                token_claims.get("exp", "?"),
            )
            return JSONResponse(
                {"detail": "Token inactive"},
                status_code=401,
            )

        # =========================
        # 🔐 ABAC ENFORCEMENT HERE
        # =========================
        raw_requests = data.get("requests")

        #log.info("raw_requests : %s", raw_requests)

        # if raw_requests is None:
        #     return JSONResponse(
        #         {"detail": "Missing ABAC attribute: requests"},
        #         status_code=403
        #     )

        # try:
        if raw_requests is not None:
            max_requests = int(raw_requests)
        # except (TypeError, ValueError):
        #     return JSONResponse(
        #         {"detail": "Invalid ABAC attribute: requests"},
        #         status_code=403
        #     )

            #log.info("max_requests : %d", max_requests)

            user_id = data.get("user_id")

            #log.info("user_id : %s", user_id)

            try:
                db = next(get_db())
                user = (db.query(UserModel).filter(UserModel.id == user_id).with_for_update(of=UserModel).one())

                log.info("user requests : %d", user.requests)

                if user.requests > max_requests:
                    return JSONResponse(
                        {"detail": "Request limit reached"},
                        status_code=429
                    )
                else:
                    user.requests += 1
                    db.commit()
                    db.close()

            except Exception as e:
                log.error("Exception : ", e)

        # (Optional) consume in Redis here
        # redis.decrby(f"user:{data['sub']}:requests", REQUEST_COST)

        # ── Login notification (once per session) ──────────────────────────
        session_id = data.get("session_state")
        user_email = data.get("email")
        if session_id and user_email and _session_is_new(session_id):
            display_name = data.get("given_name") or data.get("preferred_username") or user_email
            client_ip    = request.headers.get("X-Forwarded-For", request.client.host if request.client else "—")
            ip           = client_ip.split(",")[0].strip()
            threading.Thread(
                target=_send_login_notification,
                args=(user_email, display_name, ip),
                daemon=True,
            ).start()

        # Attach user to request
        request.state.user = data

        return await call_next(request)
