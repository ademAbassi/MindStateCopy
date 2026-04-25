"""Accounts domain — balances, RIB, account details."""
from __future__ import annotations
from . import _load


class AccountNotFound(Exception):
    pass


class AccountsService:
    """In-memory mock. In prod, replaces by core banking HTTP client with mTLS."""

    def __init__(self) -> None:
        self._accounts = _load("accounts.json")
        self._users = _load("users.json")

    def list_for_user(self, user_id: str) -> list[dict]:
        user = self._users.get(user_id)
        if not user:
            return []
        return [self._accounts[aid] for aid in user["accounts"] if aid in self._accounts]

    def get(self, account_id: str) -> dict:
        acc = self._accounts.get(account_id)
        if not acc:
            raise AccountNotFound(account_id)
        return acc

    def get_primary(self, user_id: str) -> dict | None:
        """Primary = first current account."""
        accounts = self.list_for_user(user_id)
        current = [a for a in accounts if a["type"] == "current"]
        return current[0] if current else (accounts[0] if accounts else None)

    def get_balance(self, user_id: str, account_id: str | None = None) -> dict:
        if account_id:
            acc = self.get(account_id)
            if acc["user_id"] != user_id:
                raise AccountNotFound(account_id)
        else:
            acc = self.get_primary(user_id)
            if not acc:
                raise AccountNotFound("no account")
        return {
            "account_id": acc["account_id"],
            "account_number": acc.get("account_number"),
            "agency": acc.get("agency"),
            "label": acc["label"],
            "balance": acc["balance"],
            "currency": acc["currency"],
            "iban_masked": self._mask_iban(acc["iban"]),
        }

    def generate_rib(self, user_id: str, account_id: str | None = None) -> dict:
        acc = self.get(account_id) if account_id else self.get_primary(user_id)
        if not acc or acc["user_id"] != user_id:
            raise AccountNotFound(account_id or "primary")
        user = self._users[user_id]
        return {
            "account_id": acc["account_id"],
            "label": acc["label"],
            "holder": user["full_name"],
            "iban": acc["iban"],
            "rib": acc["rib"],
            "bic": "CFCTTNTT",
            "bank_name": "Amen Bank",
            "pdf_url": f"/ai/api/amennet/banking/rib/{acc['account_id']}.pdf",
        }

    @staticmethod
    def _mask_iban(iban: str) -> str:
        if len(iban) < 8:
            return iban
        return f"{iban[:4]} **** **** **** {iban[-4:]}"


accounts_service = AccountsService()
