"""Support domain — complaints, appointments, escalation."""
from __future__ import annotations
import secrets
import time


class SupportService:
    def __init__(self) -> None:
        self._tickets: dict[str, dict] = {}
        self._appointments: dict[str, dict] = {}

    def open_ticket(self, user_id: str, subject: str, description: str, category: str = "general") -> dict:
        ticket_id = f"TKT-{secrets.token_hex(3).upper()}"
        ticket = {
            "ticket_id": ticket_id,
            "user_id": user_id,
            "subject": subject,
            "description": description,
            "category": category,
            "status": "open",
            "priority": "medium",
            "created_at": time.time(),
            "updates": [],
            "sla_hours": 48,
        }
        self._tickets[ticket_id] = ticket
        return {
            "ticket_id": ticket_id,
            "status": "open",
            "sla_hours": 48,
            "next_update": "Vous recevrez une mise à jour par email sous 24h.",
        }

    def get_ticket(self, user_id: str, ticket_id: str) -> dict | None:
        t = self._tickets.get(ticket_id)
        if not t or t["user_id"] != user_id:
            return None
        return t

    def list_tickets(self, user_id: str) -> list[dict]:
        return [t for t in self._tickets.values() if t["user_id"] == user_id]

    def book_appointment(
        self, user_id: str, branch: str, date: str, time_slot: str, reason: str
    ) -> dict:
        appt_id = f"RDV-{secrets.token_hex(3).upper()}"
        appt = {
            "appointment_id": appt_id,
            "user_id": user_id,
            "branch": branch,
            "date": date,
            "time_slot": time_slot,
            "reason": reason,
            "status": "confirmed",
        }
        self._appointments[appt_id] = appt
        return {
            "appointment_id": appt_id,
            "status": "confirmed",
            "branch": branch,
            "date": date,
            "time_slot": time_slot,
            "reminder": "Vous recevrez un SMS de rappel 24h avant.",
        }

    def escalate_to_human(self, user_id: str, context: str) -> dict:
        """Handoff to a human agent."""
        queue_ref = f"Q-{secrets.token_hex(3).upper()}"
        return {
            "queue_ref": queue_ref,
            "estimated_wait_minutes": 4,
            "context_sent": True,
            "message": "Un conseiller Amen Bank va vous répondre dans quelques minutes.",
        }


support_service = SupportService()
