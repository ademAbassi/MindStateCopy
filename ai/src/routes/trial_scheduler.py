# ai/src/routes/trial_scheduler.py
"""
Background scheduler that checks for expired trial accounts every hour
and disables them automatically in Keycloak.
"""
import os
import requests
from datetime import datetime, timezone
from apscheduler.schedulers.background import BackgroundScheduler

from ai.src.data.db import SessionLocal
from ai.src.platform_core.db.models import PendingRegistration

KEYCLOAK_URL            = os.getenv("KEYCLOAK_URL", "https://auth.mindstate.tech")
KEYCLOAK_REALM          = os.getenv("KEYCLOAK_REALM", "mindstate")
KEYCLOAK_ADMIN_USER     = os.getenv("KEYCLOAK_ADMIN", "admindstate")
KEYCLOAK_ADMIN_PASSWORD = os.getenv("KEYCLOAK_ADMIN_PASSWORD", "admin@MindState_2025")

MICROSOFT_TENANT_ID     = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID     = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL            = os.getenv("SENDER_EMAIL", "dev@mindstate.tech")

_scheduler = BackgroundScheduler()


def _kc_admin_token() -> str:
    r = requests.post(
        f"{KEYCLOAK_URL}/realms/master/protocol/openid-connect/token",
        data={
            "client_id":  "admin-cli",
            "username":   KEYCLOAK_ADMIN_USER,
            "password":   KEYCLOAK_ADMIN_PASSWORD,
            "grant_type": "password",
        },
        timeout=10,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def _graph_token() -> str:
    r = requests.post(
        f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token",
        data={
            "client_id":     MICROSOFT_CLIENT_ID,
            "client_secret": MICROSOFT_CLIENT_SECRET,
            "scope":         "https://graph.microsoft.com/.default",
            "grant_type":    "client_credentials",
        },
        timeout=15,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def _send_email(to: str, subject: str, html: str) -> bool:
    try:
        token = _graph_token()
        r = requests.post(
            f"https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail",
            json={
                "message": {
                    "subject": subject,
                    "body": {"contentType": "HTML", "content": html},
                    "toRecipients": [{"emailAddress": {"address": to}}],
                }
            },
            headers={"Authorization": f"Bearer {token}"},
            timeout=20,
        )
        return r.status_code in (200, 202)
    except Exception as e:
        print(f"[trial-scheduler] email error: {e}")
        return False


def _trial_expired_html(first_name: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/></head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:'DM Sans',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:28px;font-weight:800;color:#ffffff;letter-spacing:-1px;font-family:'Syne',Arial,sans-serif;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </div>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;">
        <tr><td style="padding:40px 36px 32px;">
          <table cellpadding="0" cellspacing="0" style="margin:0 auto 20px auto;">
            <tr><td style="background:#fef2f2;border:1.5px solid #fecaca;border-radius:999px;padding:6px 16px;">
              <span style="font-size:12px;font-weight:700;color:#dc2626;">Essai gratuit termin&eacute;</span>
            </td></tr>
          </table>
          <h2 style="font-size:22px;font-weight:800;color:#0d0122;margin:0 0 12px 0;text-align:center;">
            Votre p&eacute;riode d'essai est termin&eacute;e
          </h2>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 28px 0;text-align:center;">
            Bonjour <strong>{first_name}</strong>, votre essai gratuit de 7 jours sur <strong>Intelligo!</strong> a expir&eacute;.
            Votre compte a &eacute;t&eacute; d&eacute;sactiv&eacute;.
          </p>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 28px 0;text-align:center;">
            Pour continuer, souscrivez &agrave; un plan payant :
          </p>
          <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:24px;">
            <tr><td align="center">
              <a href="mailto:billing@mindstate.tech"
                 style="display:inline-block;background:#7c3aed;color:#ffffff;font-size:15px;font-weight:700;
                        text-decoration:none;padding:14px 36px;border-radius:10px;">
                Passer &agrave; un plan payant
              </a>
            </td></tr>
          </table>
          <table cellpadding="0" cellspacing="0" width="100%" style="background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;">
            <tr><td style="padding:16px 20px;">
              <div style="font-size:12px;font-weight:700;color:#7c3aed;margin-bottom:8px;">Nos offres</div>
              <div style="font-size:14px;color:#374151;line-height:1.7;">
                <strong>Starter</strong> &mdash; 79 DT/mois<br/>
                <strong>Pro</strong> &mdash; 199 DT/mois<br/>
                <strong>Entreprise</strong> &mdash; Sur devis
              </div>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:16px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;">
            &copy; 2026 Mindstate SARL &mdash;
            <a href="mailto:support@mindstate.tech" style="color:#7c3aed;">support@mindstate.tech</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _expire_trials() -> dict:
    """Find and disable all expired trial accounts. Returns a summary dict."""
    now = datetime.now(timezone.utc)
    expired = 0
    errors = []
    print(f"[trial-scheduler] checking for expired trials at {now.isoformat()}")

    db = SessionLocal()
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}

        # Fetch all trial users from Keycloak
        resp = requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users",
            params={"q": "plan:trial", "max": 500},
            headers=headers,
            timeout=15,
        )
        resp.raise_for_status()
        users = resp.json()

        for user in users:
            attrs = user.get("attributes") or {}
            trial_expires_list = attrs.get("trial_expires", [])
            if not trial_expires_list:
                continue

            try:
                expires_at = datetime.fromisoformat(trial_expires_list[0])
            except (ValueError, IndexError):
                continue

            if expires_at > now or not user.get("enabled", True):
                continue

            user_id = user["id"]
            email = user.get("email", "")
            first_name = user.get("firstName") or email.split("@")[0]

            try:
                # Disable account in Keycloak
                requests.put(
                    f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
                    json={
                        "enabled": False,
                        "email": email,
                        "firstName": user.get("firstName", ""),
                        "lastName": user.get("lastName", ""),
                        "attributes": {**attrs, "plan": ["trial_expired"]},
                    },
                    headers=headers,
                    timeout=10,
                ).raise_for_status()

                # Update DB
                reg = db.query(PendingRegistration).filter(
                    PendingRegistration.email == email
                ).first()
                if reg:
                    reg.status = "trial_expired"
                    db.commit()

                # Notify user
                _send_email(
                    to=email,
                    subject="Votre essai gratuit Intelligo! a expiré",
                    html=_trial_expired_html(first_name),
                )

                expired += 1
                print(f"[trial-scheduler] disabled expired trial: {email}")

            except Exception as e:
                errors.append(f"{email}: {e}")
                print(f"[trial-scheduler] error disabling {email}: {e}")

    except Exception as e:
        print(f"[trial-scheduler] fatal error: {e}")
        return {"error": str(e), "checked_at": now.isoformat()}
    finally:
        db.close()

    print(f"[trial-scheduler] done — {expired} account(s) expired")
    return {"expired_count": expired, "errors": errors, "checked_at": now.isoformat()}


def start_trial_scheduler():
    """Start the trial expiration checker (runs every hour)."""
    _scheduler.add_job(
        _expire_trials,
        "interval",
        hours=1,
        id="trial_expire_check",
        replace_existing=True,
    )
    if not _scheduler.running:
        _scheduler.start()
    print("[trial-scheduler] started — checking every 1h for expired trials")


def stop_trial_scheduler():
    """Stop the trial expiration scheduler."""
    if _scheduler.running:
        _scheduler.shutdown(wait=False)
        print("[trial-scheduler] stopped")
