"""Virements permanents (standing orders)."""
from __future__ import annotations
import secrets


class StandingOrdersService:
    def __init__(self) -> None:
        self._orders: dict[str, dict] = {}

    def create(
        self,
        user_id: str,
        beneficiary_id: str,
        amount: float,
        frequency: str,
        start_date: str,
        end_date: str | None = None,
    ) -> dict:
        allowed_freq = {"monthly", "weekly", "quarterly"}
        if frequency not in allowed_freq:
            raise ValueError(f"Fréquence invalide : {allowed_freq}")
        order_id = f"SO-{secrets.token_hex(3).upper()}"
        order = {
            "standing_order_id": order_id,
            "user_id": user_id,
            "beneficiary_id": beneficiary_id,
            "amount": amount,
            "frequency": frequency,
            "start_date": start_date,
            "end_date": end_date,
            "status": "active",
        }
        self._orders[order_id] = order
        return order

    def list_for_user(self, user_id: str) -> list[dict]:
        return [o for o in self._orders.values() if o["user_id"] == user_id]

    def cancel(self, user_id: str, order_id: str) -> dict:
        o = self._orders.get(order_id)
        if not o or o["user_id"] != user_id:
            raise ValueError("Ordre introuvable")
        o["status"] = "cancelled"
        return o


standing_orders_service = StandingOrdersService()
