"""Cards domain — block, unblock, limits."""
from __future__ import annotations
from . import _load


class CardNotFound(Exception):
    pass


class CardsService:
    def __init__(self) -> None:
        self._cards = _load("cards.json")

    def list_for_user(self, user_id: str) -> list[dict]:
        return [c for c in self._cards.values() if c["user_id"] == user_id]

    def get(self, card_id: str) -> dict:
        c = self._cards.get(card_id)
        if not c:
            raise CardNotFound(card_id)
        return c

    def block(self, user_id: str, card_id: str | None = None, reason: str = "lost") -> dict:
        cards = self.list_for_user(user_id)
        if not cards:
            raise CardNotFound("no card")
        card = next((c for c in cards if c["card_id"] == card_id), cards[0]) if card_id else cards[0]
        if card["user_id"] != user_id:
            raise CardNotFound(card_id or "")
        card["status"] = "blocked"
        card["block_reason"] = reason
        return {
            "card_id": card["card_id"],
            "masked_number": card["masked_number"],
            "status": "blocked",
            "reason": reason,
            "reissue_eta_days": 7,
            "temporary_card_available": True,
        }

    def unblock_request(self, user_id: str, card_id: str) -> dict:
        """Unblocking requires physical agency — we return the ticket ref."""
        card = self.get(card_id)
        if card["user_id"] != user_id:
            raise CardNotFound(card_id)
        return {
            "card_id": card_id,
            "status": "unblock_pending",
            "message": "Déblocage possible uniquement en agence avec pièce d'identité.",
            "ticket_ref": f"UNBLK-{card_id[-4:]}",
        }


cards_service = CardsService()
