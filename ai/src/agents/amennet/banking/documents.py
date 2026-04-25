"""Documents — attestations, relevés PDF, historique téléchargeable."""
from __future__ import annotations
import secrets
import time
from .accounts import accounts_service


ATTESTATION_TYPES = {
    "attestation_rib": "Attestation de RIB",
    "attestation_solde": "Attestation de solde",
    "attestation_compte": "Attestation d'existence de compte",
    "attestation_non_engagement": "Attestation de non-engagement",
}


class DocumentsService:
    def __init__(self) -> None:
        # In-memory store of generated documents so the download endpoint can
        # look up which attestation_type to render for a given doc_id.
        # Prod: replace with a DB table (documents) keyed by doc_id.
        self._docs: dict[str, dict] = {}

    def generate_attestation(self, user_id: str, attestation_type: str, account_id: str | None = None) -> dict:
        if attestation_type not in ATTESTATION_TYPES:
            raise ValueError(f"Type inconnu. Disponibles : {list(ATTESTATION_TYPES.keys())}")
        acc = accounts_service.get(account_id) if account_id else accounts_service.get_primary(user_id)
        if not acc or acc["user_id"] != user_id:
            raise ValueError("Compte introuvable")
        doc_id = f"DOC-{secrets.token_hex(3).upper()}"
        self._docs[doc_id] = {
            "doc_id": doc_id,
            "user_id": user_id,
            "attestation_type": attestation_type,
            "account_id": acc["account_id"],
            "created_at": time.time(),
        }
        return {
            "document_id": doc_id,
            "type": attestation_type,
            "label": ATTESTATION_TYPES[attestation_type],
            "account_id": acc["account_id"],
            # Full path so chat-rendered <a href> links work without rewriting.
            "download_url": f"/ai/api/amennet/banking/documents/{doc_id}.pdf",
            "valid_until_days": 30,
        }

    def get_doc(self, doc_id: str) -> dict | None:
        """Look up a previously generated attestation."""
        return self._docs.get(doc_id)

    def get_statement(self, user_id: str, account_id: str, month: int, year: int) -> dict:
        acc = accounts_service.get(account_id)
        if acc["user_id"] != user_id:
            raise ValueError("Compte introuvable")
        return {
            "account_id": account_id,
            "period": f"{year}-{month:02d}",
            "download_url": f"/ai/api/amennet/banking/statements/{account_id}.pdf",
        }


documents_service = DocumentsService()
