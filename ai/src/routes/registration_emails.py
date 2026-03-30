"""
Registration Emails — Intelligo! by Mindstate AI
- Disables Keycloak account immediately after signup (pending payment verification)
- Sends welcome email (account pending) to new user
- Sends admin notification with one-click activation link
- Trial accounts auto-expire after 7 days if not upgraded
Uses Microsoft Graph via dev@mindstate.tech.
"""
import os
import requests
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import UserModel, PendingRegistration

router = APIRouter(prefix="/registration", tags=["Registration Emails"])

MICROSOFT_TENANT_ID     = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID     = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL            = os.getenv("SENDER_EMAIL", "dev@mindstate.tech")
ADMIN_EMAIL             = os.getenv("ADMIN_NOTIFY_EMAIL", "billing@mindstate.tech")

KEYCLOAK_URL            = os.getenv("KEYCLOAK_URL", "https://auth.mindstate.tech")
KEYCLOAK_REALM          = os.getenv("KEYCLOAK_REALM", "mindstate")
KEYCLOAK_ADMIN_USER     = os.getenv("KEYCLOAK_ADMIN", "admindstate")
KEYCLOAK_ADMIN_PASSWORD = os.getenv("KEYCLOAK_ADMIN_PASSWORD", "admin@MindState_2025")


# ── Schema ──────────────────────────────────────────────────────────────────

PLAN_CONFIG = {
    "trial": {
        "label": "Essai Gratuit 7j",
        "default_amount": "0",
        "requests_limit": 5000,
        "costs_limit": 20.0,
    },
    "starter": {
        "label": "Starter",
        "default_amount": "79",
        "requests_limit": 500,
        "costs_limit": 2.0,       # USD monthly cap
    },
    "pro": {
        "label": "Pro",
        "default_amount": "199",
        "requests_limit": 5000,
        "costs_limit": 20.0,
    },
    "entreprise": {
        "label": "Entreprise",
        "default_amount": "0",
        "requests_limit": 999999,  # unlimited
        "costs_limit": 9999.0,    # unlimited
    },
}


class RegistrationPayload(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    company: str = ""
    plan: str = "starter"
    amount: str = "79"
    payment_method: str = ""


# ── Keycloak Admin helpers ───────────────────────────────────────────────────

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


def _disable_keycloak_user(email: str) -> tuple[bool, str]:
    """
    Finds the user by email in Keycloak and sets enabled=False.
    Returns (success, user_id).
    """
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}

        # Find user by email
        search = requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users",
            params={"email": email, "exact": "true"},
            headers=headers,
            timeout=10,
        )
        search.raise_for_status()
        users = search.json()

        if not users:
            print(f"[kc-disable] user not found: {email}")
            return False, ""

        user_id = users[0]["id"]

        # Disable the account (include email — Keycloak requires it)
        patch = requests.put(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
            json={"enabled": False, "email": email},
            headers=headers,
            timeout=10,
        )
        patch.raise_for_status()
        print(f"[kc-disable] account disabled: {email} ({user_id})")
        return True, user_id

    except Exception as e:
        print(f"[kc-disable] error for {email}: {e}")
        return False, ""


def _activate_trial_user(email: str, plan_cfg: dict) -> str:
    """
    For trial signups: keep the Keycloak account enabled and set plan=trial attribute.
    Returns the Keycloak user_id.
    """
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}

        search = requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users",
            params={"email": email, "exact": "true"},
            headers=headers,
            timeout=10,
        )
        search.raise_for_status()
        users = search.json()

        if not users:
            print(f"[kc-trial] user not found: {email}")
            return ""

        user = users[0]
        user_id = user["id"]

        # Ensure account is enabled, set plan=trial and trial_expires (7 days from now)
        trial_expires = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
        requests.put(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
            json={
                "enabled": True,
                "email": email,
                "firstName": user.get("firstName", ""),
                "lastName": user.get("lastName", ""),
                "attributes": {
                    **(user.get("attributes") or {}),
                    "plan": ["trial"],
                    "trial_expires": [trial_expires],
                },
            },
            headers=headers,
            timeout=10,
        ).raise_for_status()

        print(f"[kc-trial] account activated (trial, expires {trial_expires}): {email} ({user_id})")
        return user_id

    except Exception as e:
        print(f"[kc-trial] error for {email}: {e}")
        return ""


# ── Microsoft Graph helpers ──────────────────────────────────────────────────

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


def _send(to: str, subject: str, html: str) -> bool:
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
        print(f"[registration_emails] send error: {e}")
        return False


# ── Email templates ──────────────────────────────────────────────────────────

def _welcome_pending_html(first_name: str, plan: str, amount: str) -> str:
    plan_label = PLAN_CONFIG.get(plan, PLAN_CONFIG["starter"])["label"]
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:'DM Sans',Arial,sans-serif;-webkit-font-smoothing:antialiased;">

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:30px;font-weight:800;color:#ffffff;letter-spacing:-1px;font-family:'Syne',Arial,sans-serif;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </div>
      <div style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:3px;margin-top:5px;font-family:'DM Sans',Arial,sans-serif;">
        by Mindstate AI
      </div>
    </td></tr>
  </table>

  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">

        <tr><td style="padding:36px 40px 28px;">

          <!-- Status badge -->
          <table cellpadding="0" cellspacing="0" style="margin-bottom:22px;">
            <tr><td style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:999px;padding:6px 16px;">
              <span style="font-size:12px;font-weight:700;color:#92400e;font-family:Arial,sans-serif;">
                Compte en attente de validation
              </span>
            </td></tr>
          </table>

          <h1 style="font-size:24px;font-weight:800;color:#0d0122;margin:0 0 10px 0;letter-spacing:-0.4px;font-family:Arial,sans-serif;">
            Merci, {first_name}&nbsp;!
          </h1>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 26px 0;font-family:Arial,sans-serif;">
            Votre compte <strong>Intelligo!</strong> a bien &eacute;t&eacute; cr&eacute;&eacute;.
            Il sera <strong>activ&eacute; sous 24h ouvrables</strong>
            d&egrave;s que notre &eacute;quipe aura confirm&eacute; la r&eacute;ception de votre r&egrave;glement.
          </p>

          <!-- Plan recap -->
          <table cellpadding="0" cellspacing="0" width="100%" style="background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;margin-bottom:26px;">
            <tr><td style="padding:16px 20px;">
              <div style="font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;font-family:Arial,sans-serif;">
                Plan s&eacute;lectionn&eacute;
              </div>
              <div style="font-size:20px;font-weight:800;color:#0d0122;letter-spacing:-0.3px;font-family:Arial,sans-serif;">
                {plan_label} &mdash; {amount} DT<span style="font-size:13px;font-weight:400;color:#6b7280;">/mois</span>
              </div>
            </td></tr>
          </table>

          <!-- Steps label -->
          <div style="font-size:12px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:16px;font-family:Arial,sans-serif;">
            Ce que vous devez faire
          </div>

          <!-- Steps -->
          <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:28px;">
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;">
                <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;font-family:Arial,sans-serif;">1</div>
              </td>
              <td style="font-size:14px;color:#374151;padding-bottom:14px;vertical-align:top;line-height:1.6;font-family:Arial,sans-serif;">
                Envoyez votre preuve de paiement (virement ou re&ccedil;u de versement) &agrave;
                <a href="mailto:billing@mindstate.tech" style="color:#7c3aed;font-weight:600;">billing@mindstate.tech</a>
              </td>
            </tr>
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;">
                <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;font-family:Arial,sans-serif;">2</div>
              </td>
              <td style="font-size:14px;color:#374151;padding-bottom:14px;vertical-align:top;line-height:1.6;font-family:Arial,sans-serif;">
                Notre &eacute;quipe v&eacute;rifie le paiement et active votre compte sous <strong>24h ouvrables</strong>.
              </td>
            </tr>
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;">
                <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;font-family:Arial,sans-serif;">3</div>
              </td>
              <td style="font-size:14px;color:#374151;vertical-align:top;line-height:1.6;font-family:Arial,sans-serif;">
                Vous recevrez un e-mail de confirmation, puis connectez-vous sur
                <a href="https://ai.mindstate.tech" style="color:#7c3aed;font-weight:600;">ai.mindstate.tech</a>
              </td>
            </tr>
          </table>

        </td></tr>

        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:18px 40px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;line-height:1.6;font-family:Arial,sans-serif;">
            Une question&nbsp;? <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-weight:600;">support@mindstate.tech</a><br/>
            &copy; 2026 Mindstate SARL &mdash; Intelligo!
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>

</body>
</html>"""


def _admin_html(first_name: str, last_name: str, email: str,
                company: str, plan: str, amount: str, user_id: str) -> str:
    plan_label   = PLAN_CONFIG.get(plan, PLAN_CONFIG["starter"])["label"]
    company_line = company if company else "&mdash;"
    activate_url = f"https://ai.mindstate.tech/ai/registration/activate?user_id={user_id}&email={email}&plan={plan}"

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:#f4f3ff;font-family:'DM Sans',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:20px;">
      <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-1px;font-family:'Syne',Arial,sans-serif;display:inline;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </div>
      <span style="font-size:11px;color:rgba(255,255,255,0.4);margin-left:10px;font-family:'DM Sans',Arial,sans-serif;">
        Admin &mdash; Nouvelle inscription
      </span>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:28px 20px;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:14px;border:1px solid #e5e7eb;overflow:hidden;">
        <tr><td style="padding:28px 32px 24px;">

          <table cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
            <tr><td style="background:#fef9c3;border:1.5px solid #fde047;border-radius:999px;padding:5px 14px;">
              <span style="font-size:12px;font-weight:700;color:#854d0e;font-family:Arial,sans-serif;">
                Compte d&eacute;sactiv&eacute; &mdash; en attente de paiement
              </span>
            </td></tr>
          </table>

          <h2 style="font-size:19px;font-weight:800;color:#0d0122;margin:0 0 18px 0;font-family:Arial,sans-serif;">
            {first_name} {last_name} vient de s&apos;inscrire
          </h2>

          <table cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin-bottom:22px;">
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;width:130px;font-family:Arial,sans-serif;">Nom</td>
              <td style="padding:10px 14px;font-size:14px;font-weight:600;color:#0d0122;font-family:Arial,sans-serif;">{first_name} {last_name}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;font-family:Arial,sans-serif;">Email</td>
              <td style="padding:10px 14px;font-size:14px;border-top:1px solid #e5e7eb;">
                <a href="mailto:{email}" style="color:#7c3aed;font-weight:600;font-family:Arial,sans-serif;">{email}</a>
              </td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;font-family:Arial,sans-serif;">Entreprise</td>
              <td style="padding:10px 14px;font-size:14px;color:#0d0122;border-top:1px solid #e5e7eb;font-family:Arial,sans-serif;">{company_line}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;font-family:Arial,sans-serif;">Plan</td>
              <td style="padding:10px 14px;border-top:1px solid #e5e7eb;">
                <span style="background:#faf5ff;color:#7c3aed;font-size:13px;font-weight:700;padding:3px 10px;border-radius:999px;font-family:Arial,sans-serif;">
                  {plan_label} &mdash; {amount} DT/mois
                </span>
              </td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;font-family:Arial,sans-serif;">User ID</td>
              <td style="padding:10px 14px;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;font-family:monospace;">{user_id or "&mdash;"}</td>
            </tr>
          </table>

          <table cellpadding="0" cellspacing="0" width="100%" style="background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:12px;">
            <tr><td style="padding:18px;text-align:center;">
              <div style="font-size:13px;font-weight:600;color:#15803d;margin-bottom:12px;font-family:Arial,sans-serif;">
                Une fois le paiement re&ccedil;u, activez le compte en un clic :
              </div>
              <a href="{activate_url}"
                 style="display:inline-block;background:#15803d;color:#ffffff;font-size:14px;font-weight:700;
                        text-decoration:none;padding:12px 28px;border-radius:10px;font-family:Arial,sans-serif;">
                Activer le compte
              </a>
            </td></tr>
          </table>

        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:14px;text-align:center;">
          <span style="font-size:11px;color:#9ca3af;font-family:Arial,sans-serif;">
            Intelligo! &mdash; Mindstate SARL &mdash; Notification automatique
          </span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _activation_confirmation_html(first_name: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:'DM Sans',Arial,sans-serif;">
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
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
        <tr><td style="padding:40px 36px 32px;text-align:center;">
          <table cellpadding="0" cellspacing="0" style="margin:0 auto 20px auto;">
            <tr><td style="background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:50%;width:64px;height:64px;text-align:center;vertical-align:middle;">
              <span style="font-size:28px;line-height:64px;">&#10003;</span>
            </td></tr>
          </table>
          <h2 style="font-size:24px;font-weight:800;color:#0d0122;margin:0 0 10px 0;letter-spacing:-0.4px;font-family:Arial,sans-serif;">
            Votre compte est activ&eacute;&nbsp;!
          </h2>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 28px 0;font-family:Arial,sans-serif;">
            Bonjour <strong>{first_name}</strong>, votre paiement a &eacute;t&eacute; confirm&eacute;.<br/>
            Vous pouvez maintenant acc&eacute;der &agrave; <strong>Intelligo!</strong>
          </p>
          <a href="https://ai.mindstate.tech"
             style="display:inline-block;background:#0d0122;color:#ffffff;font-size:15px;font-weight:700;
                    text-decoration:none;padding:14px 36px;border-radius:10px;font-family:Arial,sans-serif;">
            Acc&eacute;der &agrave; la plateforme
          </a>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:16px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;font-family:Arial,sans-serif;">
            &copy; 2026 Mindstate SARL &mdash;
            <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-family:Arial,sans-serif;">support@mindstate.tech</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _trial_welcome_html(first_name: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:'DM Sans',Arial,sans-serif;-webkit-font-smoothing:antialiased;">

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:30px;font-weight:800;color:#ffffff;letter-spacing:-1px;font-family:'Syne',Arial,sans-serif;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </div>
      <div style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:3px;margin-top:5px;font-family:'DM Sans',Arial,sans-serif;">
        by Mindstate AI
      </div>
    </td></tr>
  </table>

  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">

        <tr><td style="padding:36px 40px 28px;">

          <table cellpadding="0" cellspacing="0" style="margin-bottom:22px;">
            <tr><td style="background:#ecfdf5;border:1.5px solid #a7f3d0;border-radius:999px;padding:6px 16px;">
              <span style="font-size:12px;font-weight:700;color:#047857;font-family:Arial,sans-serif;">
                Essai gratuit actif &mdash; 7 jours
              </span>
            </td></tr>
          </table>

          <h1 style="font-size:24px;font-weight:800;color:#0d0122;margin:0 0 10px 0;letter-spacing:-0.4px;font-family:Arial,sans-serif;">
            Bienvenue, {first_name}&nbsp;!
          </h1>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 26px 0;font-family:Arial,sans-serif;">
            Votre compte <strong>Intelligo!</strong> est d&eacute;j&agrave; actif.
            Vous b&eacute;n&eacute;ficiez d'un <strong>essai gratuit de 7 jours</strong>
            avec acc&egrave;s &agrave; toute la plateforme.
          </p>

          <table cellpadding="0" cellspacing="0" width="100%" style="background:#ecfdf5;border:1.5px solid #a7f3d0;border-radius:12px;margin-bottom:26px;">
            <tr><td style="padding:16px 20px;">
              <div style="font-size:11px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;font-family:Arial,sans-serif;">
                Votre offre
              </div>
              <div style="font-size:20px;font-weight:800;color:#0d0122;letter-spacing:-0.3px;font-family:Arial,sans-serif;">
                Essai Gratuit &mdash; 0 DT<span style="font-size:13px;font-weight:400;color:#6b7280;"> / 7 jours</span>
              </div>
            </td></tr>
          </table>

          <a href="https://ai.mindstate.tech"
             style="display:inline-block;background:#059669;color:#ffffff;font-size:15px;font-weight:700;
                    text-decoration:none;padding:14px 36px;border-radius:10px;font-family:Arial,sans-serif;width:100%;text-align:center;">
            Acc&eacute;der &agrave; la plateforme
          </a>

        </td></tr>

        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:18px 40px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;line-height:1.6;font-family:Arial,sans-serif;">
            Une question&nbsp;? <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-weight:600;">support@mindstate.tech</a><br/>
            &copy; 2026 Mindstate SARL &mdash; Intelligo!
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>

</body>
</html>"""


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/notify")
def notify_registration(data: RegistrationPayload, db: Session = Depends(get_db)):
    """
    Called from payment.html after user confirms payment intent.
    1. Disables the Keycloak account (pending payment verification)
    2. Saves pending registration to database
    3. Sends pending-confirmation email to user
    4. Sends admin notification with one-click activation link
    """
    plan_cfg = PLAN_CONFIG.get(data.plan, PLAN_CONFIG["starter"])
    plan_label = plan_cfg["label"]
    is_trial = data.plan == "trial"

    # 1. For trial: activate immediately. For paid plans: disable pending payment.
    if is_trial:
        disabled = False
        user_id = _activate_trial_user(data.email, plan_cfg)
    else:
        disabled, user_id = _disable_keycloak_user(data.email)

    # 2. Save pending registration
    existing = db.query(PendingRegistration).filter(PendingRegistration.email == data.email).first()
    if existing:
        existing.plan = data.plan
        existing.amount = data.amount
        existing.company = data.company
        existing.payment_method = data.payment_method
        existing.keycloak_user_id = user_id
        existing.status = "activated" if is_trial else "pending"
    else:
        reg = PendingRegistration(
            first_name=data.first_name,
            last_name=data.last_name,
            email=data.email,
            company=data.company,
            plan=data.plan,
            amount=data.amount,
            payment_method=data.payment_method,
            keycloak_user_id=user_id,
            status="activated" if is_trial else "pending",
        )
        db.add(reg)
    db.commit()

    # 2b. Apply plan quotas for trial users
    if is_trial:
        user = db.query(UserModel).filter(UserModel.email == data.email).first()
        if user:
            user.requests_limit = plan_cfg["requests_limit"]
            user.costs_limit = plan_cfg["costs_limit"]
            db.commit()

    # 3. Welcome email
    if is_trial:
        welcome_ok = _send(
            to      = data.email,
            subject = "🎉 Bienvenue sur Intelligo! — Votre essai gratuit est actif",
            html    = _trial_welcome_html(data.first_name),
        )
    else:
        welcome_ok = _send(
            to      = data.email,
            subject = "⏳ Votre compte Intelligo! est en cours de validation",
            html    = _welcome_pending_html(data.first_name, data.plan, data.amount),
        )

    # 4. Admin notification
    admin_ok = _send(
        to      = ADMIN_EMAIL,
        subject = f"[Intelligo!] Nouvelle inscription — {data.first_name} {data.last_name} ({plan_label})",
        html    = _admin_html(
            data.first_name, data.last_name, data.email,
            data.company, data.plan, data.amount, user_id
        ),
    )

    return {
        "account_disabled": disabled,
        "welcome_sent":     welcome_ok,
        "admin_notified":   admin_ok,
        "user_id":          user_id,
        "trial":            is_trial,
    }


@router.get("/activate")
def activate_user(user_id: str, email: str, plan: str = "starter", db: Session = Depends(get_db)):
    """
    One-click activation endpoint called from admin email.
    Enables the Keycloak account, applies plan quotas, and sends confirmation email.
    """
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}

        # Get first name for confirmation email
        user_resp = requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
            headers=headers, timeout=10,
        )
        user_resp.raise_for_status()
        user_data  = user_resp.json()
        first_name = user_data.get("firstName") or email.split("@")[0]

        # Enable the account and set plan attribute
        # Keycloak requires email in PUT body (user-attribute-required)
        requests.put(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
            json={
                "enabled": True,
                "email": user_data.get("email", email),
                "firstName": user_data.get("firstName", ""),
                "lastName": user_data.get("lastName", ""),
                "attributes": {
                    **(user_data.get("attributes") or {}),
                    "plan": [plan],
                },
            },
            headers=headers,
            timeout=10,
        ).raise_for_status()

        # Apply plan-based quotas
        plan_cfg = PLAN_CONFIG.get(plan, PLAN_CONFIG["starter"])
        user = db.query(UserModel).filter(UserModel.email == email).first()
        if user:
            user.requests_limit = plan_cfg["requests_limit"]
            user.costs_limit = plan_cfg["costs_limit"]
            db.commit()

        # Send activation confirmation email
        _send(
            to      = email,
            subject = "🎉 Votre compte Intelligo! est activé !",
            html    = _activation_confirmation_html(first_name),
        )

        return {
            "activated": True,
            "email": email,
            "plan": plan,
            "requests_limit": plan_cfg["requests_limit"],
            "costs_limit": plan_cfg["costs_limit"],
            "message": f"Compte activé avec le plan {plan_cfg['label']}, e-mail de confirmation envoyé.",
        }

    except Exception as e:
        return {"activated": False, "error": str(e)}


@router.post("/expire-trials")
def expire_trials():
    """
    Manual trigger for trial expiration (same logic as the background scheduler).
    Useful for debugging or forcing an immediate check.
    """
    from ai.src.routes.trial_scheduler import _expire_trials
    return _expire_trials()
