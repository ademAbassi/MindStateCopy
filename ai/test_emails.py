"""Send 3 test emails to hgara@mindstate.tech via Microsoft Graph."""
import requests

TENANT_ID = "66b14b50-25ca-4b75-976f-788366cf4b13"
CLIENT_ID = "a58080ce-57c2-4e78-a465-b90ed04caa98"
CLIENT_SECRET = "D.X8Q~AACPD65sTd89MkE6p4v~0SoCgDGSWYGbzo"
SENDER = "dev@mindstate.tech"
TO = "mhaouas@mindstate.tech"

# Get token
r = requests.post(
    f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token",
    data={
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    },
    timeout=15,
)
r.raise_for_status()
token = r.json()["access_token"]
print("Token OK")


def send(to, subject, html):
    r = requests.post(
        f"https://graph.microsoft.com/v1.0/users/{SENDER}/sendMail",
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
    status = "OK" if r.status_code in (200, 202) else f"FAIL ({r.status_code})"
    print(f"  {subject}: {status}")
    return r.status_code in (200, 202)


# ── EMAIL 1: Welcome pending (user receives) ──
email1 = """<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:30px;font-weight:800;color:#ffffff;letter-spacing:-1px;">Intelligo<span style="color:#a78bfa;">!</span></div>
      <div style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:3px;margin-top:5px;">by Mindstate AI</div>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:36px 20px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="padding:36px 40px 28px;">
          <table cellpadding="0" cellspacing="0" style="margin-bottom:22px;">
            <tr><td style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:999px;padding:6px 16px;">
              <span style="font-size:12px;font-weight:700;color:#92400e;">Compte en attente de validation</span>
            </td></tr>
          </table>
          <h1 style="font-size:24px;font-weight:800;color:#0d0122;margin:0 0 10px 0;">Merci, Hassen&nbsp;!</h1>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 26px 0;">
            Votre compte <strong>Intelligo!</strong> a bien &eacute;t&eacute; cr&eacute;&eacute;.
            Il sera <strong>activ&eacute; sous 24h ouvrables</strong>
            d&egrave;s que notre &eacute;quipe aura confirm&eacute; la r&eacute;ception de votre r&egrave;glement.
          </p>
          <table cellpadding="0" cellspacing="0" width="100%" style="background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;margin-bottom:26px;">
            <tr><td style="padding:16px 20px;">
              <div style="font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Plan s&eacute;lectionn&eacute;</div>
              <div style="font-size:20px;font-weight:800;color:#0d0122;">Pro &mdash; 199 DT<span style="font-size:13px;font-weight:400;color:#6b7280;">/mois</span></div>
            </td></tr>
          </table>
          <div style="font-size:12px;font-weight:700;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:16px;">Ce que vous devez faire</div>
          <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:28px;">
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;"><div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">1</div></td>
              <td style="font-size:14px;color:#374151;padding-bottom:14px;vertical-align:top;line-height:1.6;">Envoyez votre preuve de paiement (virement ou re&ccedil;u) &agrave; <a href="mailto:billing@mindstate.tech" style="color:#7c3aed;font-weight:600;">billing@mindstate.tech</a></td>
            </tr>
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;"><div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">2</div></td>
              <td style="font-size:14px;color:#374151;padding-bottom:14px;vertical-align:top;line-height:1.6;">Notre &eacute;quipe v&eacute;rifie le paiement et active votre compte sous <strong>24h ouvrables</strong>.</td>
            </tr>
            <tr>
              <td style="vertical-align:top;padding-right:14px;width:30px;"><div style="width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#ffffff;font-size:12px;font-weight:700;text-align:center;line-height:26px;">3</div></td>
              <td style="font-size:14px;color:#374151;vertical-align:top;line-height:1.6;">Vous recevrez un e-mail de confirmation, puis connectez-vous sur <a href="https://ai.mindstate.tech" style="color:#7c3aed;font-weight:600;">ai.mindstate.tech</a></td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:18px 40px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;line-height:1.6;">Une question&nbsp;? <a href="mailto:support@mindstate.tech" style="color:#7c3aed;font-weight:600;">support@mindstate.tech</a><br/>&copy; 2026 Mindstate SARL &mdash; Intelligo!</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""

# ── EMAIL 2: Admin notification ──
email2 = """<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#f4f3ff;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:20px;">
      <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-1px;display:inline;">Intelligo<span style="color:#a78bfa;">!</span></div>
      <span style="font-size:11px;color:rgba(255,255,255,0.4);margin-left:10px;">Admin &mdash; Nouvelle inscription</span>
    </td></tr>
  </table>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:28px 20px;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:14px;border:1px solid #e5e7eb;overflow:hidden;">
        <tr><td style="padding:28px 32px 24px;">
          <table cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
            <tr><td style="background:#fef9c3;border:1.5px solid #fde047;border-radius:999px;padding:5px 14px;">
              <span style="font-size:12px;font-weight:700;color:#854d0e;">Compte d&eacute;sactiv&eacute; &mdash; en attente de paiement</span>
            </td></tr>
          </table>
          <h2 style="font-size:19px;font-weight:800;color:#0d0122;margin:0 0 18px 0;">Hassen GARA vient de s'inscrire</h2>
          <table cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin-bottom:22px;">
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;width:130px;">Nom</td>
              <td style="padding:10px 14px;font-size:14px;font-weight:600;color:#0d0122;">Hassen GARA</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Email</td>
              <td style="padding:10px 14px;font-size:14px;border-top:1px solid #e5e7eb;"><a href="mailto:hgara@mindstate.tech" style="color:#7c3aed;font-weight:600;">hgara@mindstate.tech</a></td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Entreprise</td>
              <td style="padding:10px 14px;font-size:14px;color:#0d0122;border-top:1px solid #e5e7eb;">MindState SARL</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">Plan</td>
              <td style="padding:10px 14px;border-top:1px solid #e5e7eb;">
                <span style="background:#faf5ff;color:#7c3aed;font-size:13px;font-weight:700;padding:3px 10px;border-radius:999px;">Pro &mdash; 199 DT/mois</span>
              </td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#6b7280;border-top:1px solid #e5e7eb;">M&eacute;thode</td>
              <td style="padding:10px 14px;font-size:14px;color:#0d0122;border-top:1px solid #e5e7eb;">Virement bancaire</td>
            </tr>
          </table>
          <table cellpadding="0" cellspacing="0" width="100%" style="background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:12px;">
            <tr><td style="padding:18px;text-align:center;">
              <div style="font-size:13px;font-weight:600;color:#15803d;margin-bottom:12px;">Une fois le paiement re&ccedil;u, activez le compte via le dashboard :</div>
              <a href="https://ai.mindstate.tech/admin/registrations" style="display:inline-block;background:#15803d;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:10px;">Ouvrir le dashboard</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:14px;text-align:center;">
          <span style="font-size:11px;color:#9ca3af;">Intelligo! &mdash; Mindstate SARL &mdash; Notification automatique</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""

# ── EMAIL 3: Activation confirmation ──
email3 = """<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F4F3FF;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06000f;">
    <tr><td align="center" style="padding:28px 20px 22px;">
      <div style="font-size:28px;font-weight:800;color:#ffffff;letter-spacing:-1px;">Intelligo<span style="color:#a78bfa;">!</span></div>
      <div style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:3px;margin-top:5px;">by Mindstate AI</div>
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
          <h2 style="font-size:24px;font-weight:800;color:#0d0122;margin:0 0 10px 0;">Votre compte est activ&eacute;&nbsp;!</h2>
          <p style="font-size:15px;color:#6b7280;line-height:1.6;margin:0 0 28px 0;">
            Bonjour <strong>Hassen</strong>, votre paiement a &eacute;t&eacute; confirm&eacute;.<br/>
            Vous pouvez maintenant acc&eacute;der &agrave; <strong>Intelligo!</strong>
          </p>
          <a href="https://ai.mindstate.tech" style="display:inline-block;background:#0d0122;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 36px;border-radius:10px;">Acc&eacute;der &agrave; la plateforme</a>
        </td></tr>
        <tr><td style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:16px;text-align:center;">
          <p style="font-size:12px;color:#9ca3af;margin:0;">&copy; 2026 Mindstate SARL &mdash; <a href="mailto:support@mindstate.tech" style="color:#7c3aed;">support@mindstate.tech</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""

print("\nEnvoi des 3 emails de test a hgara@mindstate.tech...")
send(TO, "[TEST] Votre compte Intelligo! est en cours de validation", email1)
send(TO, "[TEST] [Admin] Nouvelle inscription - Hassen GARA (Pro)", email2)
send(TO, "[TEST] Votre compte Intelligo! est active !", email3)
print("\nDone! Check your inbox.")
