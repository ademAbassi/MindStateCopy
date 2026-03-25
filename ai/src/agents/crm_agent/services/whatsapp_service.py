"""
CRM Agent — WhatsApp notification service (via Twilio REST API).

Envoie des messages WhatsApp aux commerciaux pour les alerter
sur les deals importants/critiques à traiter.

Utilise l'API REST de Twilio directement (via requests) — pas besoin du package twilio.
"""
import requests
from typing import List, Dict
from datetime import date

from ..config import TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM
from ..utils.logger import log


def send_whatsapp_message(to_number: str, message: str) -> dict:
    """
    Envoie un message WhatsApp via l'API REST Twilio.

    Args:
        to_number: Numéro du destinataire au format +216XXXXXXXX
        message:   Texte du message (max ~1600 caractères)

    Returns:
        dict avec status (success/error) et details.
    """
    if not TWILIO_ACCOUNT_SID or not TWILIO_AUTH_TOKEN:
        log.warning("[WHATSAPP] Twilio credentials non configurées. Message ignoré.")
        return {"status": "error", "message": "Twilio credentials manquantes"}

    url = f"https://api.twilio.com/2010-04-01/Accounts/{TWILIO_ACCOUNT_SID}/Messages.json"

    # Assurer le format whatsapp:+XXX
    if not to_number.startswith("whatsapp:"):
        to_number = f"whatsapp:{to_number}"

    from_number = TWILIO_WHATSAPP_FROM
    if not from_number.startswith("whatsapp:"):
        from_number = f"whatsapp:{from_number}"

    try:
        resp = requests.post(
            url,
            data={
                "From": from_number,
                "To": to_number,
                "Body": message,
            },
            auth=(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN),
            timeout=10,
        )

        if resp.status_code in (200, 201):
            sid = resp.json().get("sid", "")
            log.info("[WHATSAPP] ✅ Message envoyé à %s (SID: %s)", to_number, sid)
            return {"status": "success", "sid": sid, "to": to_number}
        else:
            error_msg = resp.json().get("message", resp.text[:200])
            log.error("[WHATSAPP] ❌ Échec envoi à %s: %s", to_number, error_msg)
            return {"status": "error", "message": error_msg}

    except Exception as e:
        log.error("[WHATSAPP] Exception envoi à %s: %s", to_number, e)
        return {"status": "error", "message": str(e)}


def send_deals_reminder(to_number: str, deals: List[dict]) -> dict:
    """
    Envoie un rappel WhatsApp avec la liste des deals urgents et les actions concrètes.

    Args:
        to_number: Numéro WhatsApp du destinataire
        deals:     Liste de dicts avec deal_name, score_total, classification, actions
    """
    if not deals:
        return {"status": "skip", "message": "Aucun deal urgent à rappeler."}

    today = date.today().strftime("%d/%m/%Y")

    lines = [
        f"🚨 *CRM Agent — Rappel du {today}*",
        f"*{len(deals)} deal(s)* à traiter aujourd'hui :",
        "",
    ]

    for i, d in enumerate(deals[:5], 1):  # Max 5 deals pour respecter limite Twilio
        classification = d.get("classification", "")
        revenue = d.get("expected_revenue", 0) or 0

        # En-tête du deal
        lines.append(
            f" *{i}. {d.get('deal_name', 'Deal')[:40]}*\n"
            f"   Score: {d.get('score_total', 0):.0f}/100 — {classification}\n"
            f"   💰 {revenue:,.0f} TND"
        )

        # Actions concrètes (max 2 pour gagner de la place)
        actions = d.get("actions", [])
        if actions:
            for action in actions[:2]:
                lines.append(f"   • {action[:60]}")
        else:
            action = d.get("action_recommandee", "Action requise")
            lines.append(f"   ➡️ {action[:60]}")

        lines.append("")

    lines.append(" _Ouvrez le dashboard CRM pour plus de détails._")

    message = "\n".join(lines)
    # Sécurité : tronquer si > 1550 caractères
    if len(message) > 1550:
        message = message[:1540] + "\n..."
    return send_whatsapp_message(to_number, message)

