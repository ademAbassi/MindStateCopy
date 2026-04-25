"""Chèques — commande chéquier, opposition, suivi."""
from __future__ import annotations
import secrets


class ChequesService:
    def __init__(self) -> None:
        self._orders: dict[str, dict] = {}
        self._oppositions: dict[str, dict] = {}

    def order_chequier(self, user_id: str, account_id: str, nb_formules: int = 25) -> dict:
        order_id = f"CHQ-{secrets.token_hex(3).upper()}"
        order = {
            "order_id": order_id,
            "user_id": user_id,
            "account_id": account_id,
            "nb_formules": nb_formules,
            "status": "in_progress",
            "delivery": "agence",
            "eta_days": 5,
        }
        self._orders[order_id] = order
        return {
            "order_id": order_id,
            "nb_formules": nb_formules,
            "delivery_eta_days": 5,
            "pickup_branch": "Agence Tunis Bourguiba",
            "status": "in_progress",
        }

    def oppose_cheque(self, user_id: str, cheque_number: str, reason: str) -> dict:
        allowed = {"perte", "vol", "utilisation_frauduleuse", "redressement_judiciaire"}
        if reason not in allowed:
            raise ValueError(f"Motif invalide. Autorisés : {allowed}")
        opp_id = f"OPP-{secrets.token_hex(3).upper()}"
        self._oppositions[opp_id] = {
            "opposition_id": opp_id,
            "user_id": user_id,
            "cheque_number": cheque_number,
            "reason": reason,
            "status": "active",
        }
        return {
            "opposition_id": opp_id,
            "cheque_number": cheque_number,
            "reason": reason,
            "status": "active",
            "confirmation": "Opposition enregistrée. Envoyez le courrier de confirmation sous 48h.",
        }


cheques_service = ChequesService()
