"""Transfers domain — beneficiaries lookup, initiate, confirm."""
from __future__ import annotations
import secrets
import time
from datetime import datetime
from . import _load
from .accounts import accounts_service
from .transactions import transactions_service


class TransferError(Exception):
    pass


class InsufficientFunds(TransferError):
    pass


class BeneficiaryNotFound(TransferError):
    pass


class TransfersService:
    """Two-step transfer with OTP confirmation. Critical: always require confirm step."""

    def __init__(self) -> None:
        self._beneficiaries = _load("beneficiaries.json")
        self._pending: dict[str, dict] = {}
        self._completed: list[dict] = []

    def list_beneficiaries(self, user_id: str) -> list[dict]:
        return list(self._beneficiaries.get(user_id, []))

    def lookup_beneficiary(self, user_id: str, query: str) -> list[dict]:
        q = (query or "").strip().lower()
        if not q:
            return []
        matches = [
            b for b in self._beneficiaries.get(user_id, [])
            if q in b["name"].lower() or q in b["iban"].lower()
        ]
        return matches

    def initiate(
        self,
        user_id: str,
        beneficiary_id: str | None,
        amount: float,
        currency: str = "TND",
        reason: str | None = None,
        source_account_id: str | None = None,
    ) -> dict:
        """Step 1: create a pending transfer, send OTP (mocked)."""
        if amount <= 0:
            raise TransferError("Montant invalide")

        beneficiary = None
        if beneficiary_id:
            for b in self._beneficiaries.get(user_id, []):
                if b["beneficiary_id"] == beneficiary_id:
                    beneficiary = b
                    break
        if not beneficiary:
            raise BeneficiaryNotFound(beneficiary_id or "")

        source = accounts_service.get(source_account_id) if source_account_id else accounts_service.get_primary(user_id)
        if not source or source["user_id"] != user_id:
            raise TransferError("Compte source introuvable")
        if source["balance"] < amount:
            raise InsufficientFunds(f"Solde insuffisant : {source['balance']} {source['currency']}")

        tx_ref = f"TXN-{secrets.token_hex(3).upper()}"
        pending = {
            "tx_ref": tx_ref,
            "user_id": user_id,
            "source_account_id": source["account_id"],
            "beneficiary": beneficiary,
            "amount": amount,
            "currency": currency,
            "reason": reason,
            "status": "pending_otp",
            "created_at": time.time(),
            "otp_required": True,
            "step_up_required": amount > 500,
        }
        self._pending[tx_ref] = pending

        return {
            "tx_ref": tx_ref,
            "status": "pending_confirmation",
            "beneficiary_name": beneficiary["name"],
            "beneficiary_iban_masked": beneficiary["masked_iban"],
            "amount": amount,
            "currency": currency,
            "source_account": source["label"],
            "fee": 0.0,
            "otp_sent_to": "+216 ** *** 678",
            "expires_in_seconds": 300,
        }

    def confirm(self, user_id: str, tx_ref: str, otp_code: str, demo_otp: str = "123456") -> dict:
        """Step 2: validate OTP and commit."""
        pending = self._pending.get(tx_ref)
        if not pending:
            raise TransferError("Référence inconnue ou expirée")
        if pending["user_id"] != user_id:
            raise TransferError("Non autorisé")
        if time.time() - pending["created_at"] > 300:
            del self._pending[tx_ref]
            raise TransferError("OTP expiré, recommencez")
        if otp_code != demo_otp:
            raise TransferError("Code OTP incorrect")

        source = accounts_service.get(pending["source_account_id"])
        source["balance"] = round(source["balance"] - pending["amount"], 3)

        pending["status"] = "completed"
        pending["completed_at"] = time.time()
        self._completed.append(pending)
        del self._pending[tx_ref]

        # Materialize a debit transaction so the UI table & history reflect the
        # transfer immediately. Same shape as data/transactions.json entries.
        beneficiary_name = pending["beneficiary"]["name"]
        new_tx = {
            "tx_id": f"TX-{secrets.token_hex(4).upper()}",
            "date": datetime.now().strftime("%Y-%m-%d"),
            "label": f"VIR {beneficiary_name}" + (f" — {pending['reason']}" if pending.get("reason") else ""),
            "category": "virements",
            "amount": -float(pending["amount"]),
            "balance_after": source["balance"],
            "type": "virement",
        }
        # Insert at the front (most recent first) — list_for_account already
        # returns these in insertion order.
        transactions_service._tx.setdefault(source["account_id"], []).insert(0, new_tx)

        return {
            "tx_ref": tx_ref,
            "status": "completed",
            "beneficiary_name": beneficiary_name,
            "amount": pending["amount"],
            "currency": pending["currency"],
            "new_balance": source["balance"],
            "completed_at": pending["completed_at"],
        }


transfers_service = TransfersService()
