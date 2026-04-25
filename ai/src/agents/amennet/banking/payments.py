"""Payments domain — bills (STEG, SONEDE, Topnet) and mobile recharge."""
from __future__ import annotations
import secrets
from .accounts import accounts_service


BILLERS = {
    "STEG": {"name": "STEG (Électricité)", "regex": r"^\d{8,12}$"},
    "SONEDE": {"name": "SONEDE (Eau)", "regex": r"^\d{8,12}$"},
    "TOPNET": {"name": "Topnet (Internet)", "regex": r"^\d{6,10}$"},
    "ORANGE": {"name": "Orange Fixe", "regex": r"^\d{8}$"},
}

CARRIERS = {"Ooredoo": [5, 10, 20, 50], "Orange": [5, 10, 20, 50], "TT": [5, 10, 20, 50]}


class PaymentsService:
    def pay_bill(self, user_id: str, biller_code: str, reference: str, amount: float) -> dict:
        biller = BILLERS.get(biller_code.upper())
        if not biller:
            raise ValueError(f"Facturier inconnu : {biller_code}")
        source = accounts_service.get_primary(user_id)
        if not source or source["balance"] < amount:
            raise ValueError("Solde insuffisant")
        source["balance"] = round(source["balance"] - amount, 3)
        return {
            "payment_ref": f"PAY-{secrets.token_hex(3).upper()}",
            "biller": biller["name"],
            "reference": reference,
            "amount": amount,
            "currency": "TND",
            "status": "completed",
            "new_balance": source["balance"],
        }

    def recharge_mobile(self, user_id: str, carrier: str, phone: str, amount: float) -> dict:
        carrier_upper = carrier.strip()
        if carrier_upper not in CARRIERS:
            raise ValueError(f"Opérateur inconnu : {carrier}. Supportés : {list(CARRIERS.keys())}")
        if amount not in CARRIERS[carrier_upper]:
            raise ValueError(f"Montant invalide. Disponibles : {CARRIERS[carrier_upper]}")
        source = accounts_service.get_primary(user_id)
        if not source or source["balance"] < amount:
            raise ValueError("Solde insuffisant")
        source["balance"] = round(source["balance"] - amount, 3)
        return {
            "recharge_ref": f"RCH-{secrets.token_hex(3).upper()}",
            "carrier": carrier_upper,
            "phone": phone,
            "amount": amount,
            "currency": "TND",
            "status": "completed",
            "new_balance": source["balance"],
        }


payments_service = PaymentsService()
