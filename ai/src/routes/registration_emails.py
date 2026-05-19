"""
Registration Emails - Intelligo! by MindState AI
- Disables Keycloak account immediately after signup (pending payment verification)
- Sends welcome email (account pending) to new user
- Sends admin notification with one-click activation link
- Trial accounts auto-expire after 14 days if not upgraded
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
        "label": "Essai Gratuit 14j",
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

        # Ensure account is enabled, set plan=trial and trial_expires (14 days from now)
        trial_expires = (datetime.now(timezone.utc) + timedelta(days=14)).isoformat()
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
    missing = [
        name for name, value in {
            "MICROSOFT_TENANT_ID": MICROSOFT_TENANT_ID,
            "MICROSOFT_CLIENT_ID": MICROSOFT_CLIENT_ID,
            "MICROSOFT_CLIENT_SECRET": MICROSOFT_CLIENT_SECRET,
        }.items()
        if not value
    ]
    if missing:
        raise RuntimeError(f"Missing Microsoft Graph configuration: {', '.join(missing)}")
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
        ok = r.status_code in (200, 202)
        if not ok:
            print(
                f"[registration_emails] send rejected to={to} "
                f"status={r.status_code} body={r.text[:500]}"
            )
        else:
            print(f"[registration_emails] send accepted to={to} subject={subject[:80]}")
        return ok
    except Exception as e:
        print(f"[registration_emails] send error: {e}")
        return False


# ── Email templates ──────────────────────────────────────────────────────────

def _email_shell(title: str, subtitle: str, body: str, footer_note: str = "") -> str:
    note = footer_note or "Copyright 2026 by MindState AI"
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
</head>
<body style="margin:0;padding:0;background:#fff7fb;font-family:Arial,'Helvetica Neue',sans-serif;color:#0b0320;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:radial-gradient(circle at 18% 10%,rgba(255,122,48,.18),transparent 30%),radial-gradient(circle at 82% 4%,rgba(196,58,146,.18),transparent 34%),linear-gradient(135deg,#fff8f1 0%,#fff 42%,#fff3fa 100%);">
    <tr>
      <td align="center" style="padding:34px 18px;">
        <table width="620" cellpadding="0" cellspacing="0" style="width:100%;max-width:620px;border-radius:28px;border:1px solid rgba(226,232,240,.85);background:rgba(255,255,255,.9);box-shadow:0 28px 70px rgba(15,23,42,.12);overflow:hidden;">
          <tr>
            <td style="padding:34px 38px 22px;">
              <div style="font-size:32px;font-weight:900;letter-spacing:-1.3px;line-height:1;color:#080018;">
                Intelligo<span style="color:#d13a94;">!</span>
              </div>
              <div style="font-size:10px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:#667085;margin-top:8px;">
                by MindState AI
              </div>
              <div style="width:88px;height:2px;background:linear-gradient(90deg,#ff7a30,#d13a94);margin-top:16px;"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:10px 38px 8px;">
              <div style="display:inline-block;padding:7px 14px;border-radius:999px;background:#fff;border:1px solid #ffd4e7;color:#c43a92;font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;">
                {subtitle}
              </div>
              <h1 style="margin:22px 0 10px;font-size:30px;line-height:1.12;font-weight:900;letter-spacing:-.8px;color:#0b0320;">
                {title}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:0 38px 34px;">
              {body}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 38px;background:rgba(255,247,251,.82);border-top:1px solid rgba(226,232,240,.8);">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:12px;color:#8a94a6;font-weight:700;line-height:1.6;">
                    {note}<br/>
                    <a href="mailto:support@mindstate.tech" style="color:#c43a92;text-decoration:none;font-weight:800;">support@mindstate.tech</a>
                  </td>
                  <td align="right" style="font-size:20px;color:#d13a94;font-weight:900;">∞</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _info_card(label: str, value: str) -> str:
    return f"""
      <div style="padding:14px 16px;border-radius:16px;border:1px solid #ead7e6;background:#fff;">
        <div style="font-size:10px;font-weight:900;letter-spacing:.1em;text-transform:uppercase;color:#98a2b3;margin-bottom:5px;">{label}</div>
        <div style="font-size:16px;font-weight:900;color:#0b0320;line-height:1.35;">{value}</div>
      </div>
    """


def _cta(label: str, href: str, color: str = "linear-gradient(135deg,#ff7a30,#d13a94)") -> str:
    return f"""
      <a href="{href}" style="display:block;text-align:center;text-decoration:none;margin-top:22px;padding:15px 22px;border-radius:18px;background:{color};color:#fff;font-size:15px;font-weight:900;box-shadow:0 18px 34px rgba(196,58,146,.22);">
        {label}
      </a>
    """


def _welcome_pending_html(first_name: str, plan: str, amount: str) -> str:
    plan_label = PLAN_CONFIG.get(plan, PLAN_CONFIG["starter"])["label"]
    body = f"""
      <p style="font-size:16px;line-height:1.7;color:#475467;margin:0 0 20px;">
        Bonjour <strong>{first_name}</strong>, votre compte Intelligo! a bien ete cree.
        Il sera active sous <strong>24h ouvrables</strong> apres verification du paiement.
      </p>
      {_info_card("Plan selectionne", f"{plan_label} - {amount} DT / mois")}
      <div style="height:16px;"></div>
      {_info_card("Etape suivante", "Envoyez votre preuve de paiement a billing@mindstate.tech")}
      <p style="font-size:14px;line-height:1.7;color:#667085;margin:18px 0 0;">
        Nous vous envoyons un second e-mail des que votre espace est actif.
      </p>
    """
    return _email_shell(
        title=f"Merci, {first_name} !",
        subtitle="Compte en attente de validation",
        body=body,
    )


def _admin_html(first_name: str, last_name: str, email: str,
                company: str, plan: str, amount: str, user_id: str) -> str:
    plan_label   = PLAN_CONFIG.get(plan, PLAN_CONFIG["starter"])["label"]
    company_line = company if company else "&mdash;"
    activate_url = f"https://ai.mindstate.tech/ai/registration/activate?user_id={user_id}&email={email}&plan={plan}"
    status = "Essai trial active automatiquement" if plan == "trial" else "Compte en attente de paiement"
    body = f"""
      <p style="font-size:16px;line-height:1.7;color:#475467;margin:0 0 18px;">
        Nouvelle inscription detectee depuis la page Register Intelligo!.
      </p>
      {_info_card("Utilisateur", f"{first_name} {last_name}")}
      <div style="height:12px;"></div>
      {_info_card("Email", f'<a href="mailto:{email}" style="color:#c43a92;text-decoration:none;">{email}</a>')}
      <div style="height:12px;"></div>
      {_info_card("Entreprise", company_line)}
      <div style="height:12px;"></div>
      {_info_card("Offre", f"{plan_label} - {amount} DT")}
      <div style="height:12px;"></div>
      {_info_card("Statut", status)}
      {_cta("Ouvrir / activer le compte", activate_url)}
    """
    return _email_shell(
        title=f"{first_name} {last_name} vient de s'inscrire",
        subtitle="Notification billing",
        body=body,
        footer_note=f"Notification automatique envoyee a {ADMIN_EMAIL}",
    )


def _activation_confirmation_html(first_name: str) -> str:
    body = f"""
      <p style="font-size:16px;line-height:1.7;color:#475467;margin:0 0 20px;">
        Bonjour <strong>{first_name}</strong>, votre compte est maintenant actif.
        Vous pouvez acceder a votre espace Intelligo! et demarrer vos workflows IA.
      </p>
      {_info_card("Acces plateforme", "Chat IA, agents metier, workspaces et connecteurs")}
      {_cta("Acceder a Intelligo!", "https://ai.mindstate.tech")}
    """
    return _email_shell(
        title="Votre compte est active !",
        subtitle="Acces confirme",
        body=body,
    )


def _trial_welcome_html(first_name: str) -> str:
    body = f"""
      <p style="font-size:16px;line-height:1.7;color:#475467;margin:0 0 20px;">
        Bonjour <strong>{first_name}</strong>, votre essai gratuit Intelligo! est actif.
        Vous avez <strong>14 jours</strong> pour explorer le chat IA, les agents metier et les workspaces.
      </p>
      {_info_card("Offre active", "Essai gratuit - 14 jours - 0 DT")}
      <div style="height:12px;"></div>
      {_info_card("Inclus", "MindState Reasoner, agents metier, conversations et espaces de travail")}
      {_cta("Acceder a mon essai", "https://ai.mindstate.tech")}
    """
    return _email_shell(
        title=f"Bienvenue, {first_name} !",
        subtitle="Essai gratuit actif",
        body=body,
    )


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
