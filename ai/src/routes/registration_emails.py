"""
Registration Emails — Intelligo! by Mindstate AI
Sends welcome email to new user + admin notification on signup.
Uses Microsoft Graph via dev@mindstate.tech.
"""
import os
import requests
from fastapi import APIRouter
from pydantic import BaseModel, EmailStr

router = APIRouter(prefix="/registration", tags=["Registration Emails"])

MICROSOFT_TENANT_ID    = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID    = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET= os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL           = os.getenv("SENDER_EMAIL", "dev@mindstate.tech")
ADMIN_EMAIL            = os.getenv("ADMIN_NOTIFY_EMAIL", "billing@mindstate.tech")


# ── Schema ─────────────────────────────────────────────────────────────────

class RegistrationPayload(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    company: str = ""
    plan: str = "starter"
    amount: str = "79"


# ── Microsoft Graph helpers ─────────────────────────────────────────────────

def _get_token() -> str:
    url = f"https://login.microsoftonline.com/{MICROSOFT_TENANT_ID}/oauth2/v2.0/token"
    r = requests.post(url, data={
        "client_id":     MICROSOFT_CLIENT_ID,
        "client_secret": MICROSOFT_CLIENT_SECRET,
        "scope":         "https://graph.microsoft.com/.default",
        "grant_type":    "client_credentials",
    }, timeout=15)
    r.raise_for_status()
    return r.json()["access_token"]


def _send(to: str, subject: str, html: str) -> bool:
    try:
        token = _get_token()
        url   = f"https://graph.microsoft.com/v1.0/users/{SENDER_EMAIL}/sendMail"
        payload = {
            "message": {
                "subject": subject,
                "body": {"contentType": "HTML", "content": html},
                "toRecipients": [{"emailAddress": {"address": to}}],
            }
        }
        r = requests.post(url, json=payload,
                          headers={"Authorization": f"Bearer {token}"},
                          timeout=20)
        return r.status_code in (200, 202)
    except Exception as e:
        print(f"[registration_emails] send error: {e}")
        return False


# ── Email templates ─────────────────────────────────────────────────────────

def _welcome_html(first_name: str, plan: str, amount: str) -> str:
    plan_label = "Pro" if plan == "pro" else "Starter"
    return f"""<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Bienvenue sur Intelligo!</title></head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased;">

  <!-- Header -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 24px;">
      <span style="font-family:Georgia,serif;font-size:30px;font-weight:900;color:#fff;letter-spacing:-0.5px;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </span>
      <div style="font-size:10px;color:rgba(255,255,255,0.38);text-transform:uppercase;letter-spacing:3px;margin-top:4px;">
        by Mindstate AI
      </div>
    </td></tr>
  </table>

  <!-- Body -->
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 20px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.06);">

        <!-- Welcome block -->
        <tr><td style="padding:40px 40px 28px;">
          <h1 style="font-size:26px;font-weight:800;color:#0d0122;margin:0 0 8px 0;letter-spacing:-0.4px;">
            Bienvenue, {first_name}&nbsp;!
          </h1>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 28px 0;">
            Votre compte <strong>Intelligo!</strong> est créé. Vous avez choisi le plan
            <strong style="color:#7c3aed;">{plan_label}</strong> — votre accès sera activé
            sous <strong>24h ouvrables</strong> après confirmation du règlement.
          </p>

          <!-- Plan badge -->
          <table cellpadding="0" cellspacing="0" style="background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;width:100%;margin-bottom:28px;">
            <tr>
              <td style="padding:18px 22px;">
                <div style="font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Votre abonnement</div>
                <div style="font-size:20px;font-weight:800;color:#0d0122;letter-spacing:-0.3px;">{plan_label} — {amount} DT<span style="font-size:13px;font-weight:400;color:#6b7280;">/mois</span></div>
              </td>
            </tr>
          </table>

          <!-- Steps -->
          <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:32px;">
            <tr><td style="padding:0 0 14px 0;">
              <div style="font-size:12px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:14px;">Prochaines étapes</div>
            </td></tr>
            <tr><td>
              <table cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align:top;padding-right:12px;width:28px;">
                    <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#fff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">1</div>
                  </td>
                  <td style="font-size:14px;color:#374151;padding-bottom:12px;vertical-align:top;line-height:1.5;">
                    Effectuez votre règlement (virement ou versement Banque Zitouna) et envoyez la preuve à <a href="mailto:billing@mindstate.tech" style="color:#7c3aed;font-weight:600;">billing@mindstate.tech</a>
                  </td>
                </tr>
                <tr>
                  <td style="vertical-align:top;padding-right:12px;width:28px;">
                    <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#fff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">2</div>
                  </td>
                  <td style="font-size:14px;color:#374151;padding-bottom:12px;vertical-align:top;line-height:1.5;">
                    Sous 24h ouvrables, votre accès est activé et vous recevez un e-mail de confirmation.
                  </td>
                </tr>
                <tr>
                  <td style="vertical-align:top;padding-right:12px;width:28px;">
                    <div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#fff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">3</div>
                  </td>
                  <td style="font-size:14px;color:#374151;vertical-align:top;line-height:1.5;">
                    Connectez-vous sur <a href="https://ai.mindstate.tech" style="color:#7c3aed;font-weight:600;">ai.mindstate.tech</a> et commencez à piloter vos opérations.
                  </td>
                </tr>
              </table>
            </td></tr>
          </table>

          <!-- CTA -->
          <table cellpadding="0" cellspacing="0" width="100%">
            <tr><td align="center">
              <a href="https://ai.mindstate.tech"
                 style="display:inline-block;background:#0d0122;color:#fff;font-size:15px;font-weight:700;
                        text-decoration:none;padding:14px 36px;border-radius:10px;letter-spacing:0.1px;">
                Accéder à la plateforme →
              </a>
            </td></tr>
          </table>
        </td></tr>

        <!-- Footer -->
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:20px 40px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;line-height:1.6;">
            Une question ? Écrivez-nous à
            <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-weight:600;">support@mindstate.tech</a><br/>
            © 2026 Mindstate SARL — Intelligo!
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>

</body>
</html>"""


def _admin_html(first_name: str, last_name: str, email: str,
                company: str, plan: str, amount: str) -> str:
    plan_label = "Pro" if plan == "pro" else "Starter"
    company_line = company if company else "—"
    return f"""<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#f4f3ff;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:20px;">
      <span style="font-family:Georgia,serif;font-size:22px;font-weight:900;color:#fff;">
        Intelligo<span style="color:#a78bfa;">!</span>
      </span>
      <span style="font-size:11px;color:rgba(255,255,255,0.4);margin-left:8px;">Admin — Nouvelle inscription</span>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 20px;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:14px;border:1px solid #e5e7eb;overflow:hidden;">
        <tr><td style="padding:32px;">
          <div style="display:inline-block;background:#dcfce7;color:#15803d;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin-bottom:20px;">
            🎉 Nouveau client
          </div>
          <h2 style="font-size:20px;font-weight:800;color:#0d0122;margin:0 0 20px 0;">
            {first_name} {last_name} vient de s'inscrire
          </h2>
          <table cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin-bottom:24px;">
            <tr style="background:#f9fafb;">
              <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#6b7280;width:140px;">Nom complet</td>
              <td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0d0122;">{first_name} {last_name}</td>
            </tr>
            <tr>
              <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Email</td>
              <td style="padding:10px 16px;font-size:14px;color:#0d0122;border-top:1px solid #e5e7eb;">
                <a href="mailto:{email}" style="color:#7c3aed;font-weight:600;">{email}</a>
              </td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Entreprise</td>
              <td style="padding:10px 16px;font-size:14px;color:#0d0122;border-top:1px solid #e5e7eb;">{company_line}</td>
            </tr>
            <tr>
              <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Plan</td>
              <td style="padding:10px 16px;border-top:1px solid #e5e7eb;">
                <span style="background:#faf5ff;color:#7c3aed;font-size:13px;font-weight:700;padding:3px 10px;border-radius:999px;">
                  {plan_label} — {amount} DT/mois
                </span>
              </td>
            </tr>
          </table>
          <p style="font-size:13px;color:#6b7280;margin:0;line-height:1.6;">
            ⏳ En attente de preuve de règlement sur
            <a href="mailto:billing@mindstate.tech" style="color:#7c3aed;font-weight:600;">billing@mindstate.tech</a>
          </p>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:16px;text-align:center;">
          <span style="font-size:11px;color:#9ca3af;">Intelligo! — Mindstate SARL — Notification automatique</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


# ── Endpoint ────────────────────────────────────────────────────────────────

@router.post("/notify")
def notify_registration(data: RegistrationPayload):
    """
    Called after user completes signup + payment confirmation.
    Sends:
    - Welcome email to the new user
    - Admin notification to ADMIN_NOTIFY_EMAIL
    """
    plan_label = "Pro" if data.plan == "pro" else "Starter"

    welcome_ok = _send(
        to      = data.email,
        subject = f"Bienvenue sur Intelligo!, {data.first_name} !",
        html    = _welcome_html(data.first_name, data.plan, data.amount),
    )

    admin_ok = _send(
        to      = ADMIN_EMAIL,
        subject = f"[Intelligo!] Nouvelle inscription — {data.first_name} {data.last_name} ({plan_label})",
        html    = _admin_html(
            data.first_name, data.last_name, data.email,
            data.company, data.plan, data.amount
        ),
    )

    return {
        "welcome_sent": welcome_ok,
        "admin_notified": admin_ok,
    }
