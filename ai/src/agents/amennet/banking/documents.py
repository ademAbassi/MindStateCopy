"""Documents — attestations, relevés PDF, historique téléchargeable."""
from __future__ import annotations
import secrets
from .accounts import accounts_service


ATTESTATION_TYPES = {
    "attestation_rib": "Attestation de RIB",
    "attestation_solde": "Attestation de solde",
    "attestation_compte": "Attestation d'existence de compte",
    "attestation_non_engagement": "Attestation de non-engagement",
}


class DocumentsService:
    def generate_attestation(self, user_id: str, attestation_type: str, account_id: str | None = None) -> dict:
        if attestation_type not in ATTESTATION_TYPES:
            raise ValueError(f"Type inconnu. Disponibles : {list(ATTESTATION_TYPES.keys())}")
        acc = accounts_service.get(account_id) if account_id else accounts_service.get_primary(user_id)
        if not acc or acc["user_id"] != user_id:
            raise ValueError("Compte introuvable")
        doc_id = f"DOC-{secrets.token_hex(3).upper()}"
        return {
            "document_id": doc_id,
            "type": attestation_type,
            "label": ATTESTATION_TYPES[attestation_type],
            "account_id": acc["account_id"],
            "download_url": f"/api/banking/documents/{doc_id}.pdf",
            "valid_until_days": 30,
        }

    def get_statement(self, user_id: str, account_id: str, month: int, year: int) -> dict:
        acc = accounts_service.get(account_id)
        if acc["user_id"] != user_id:
            raise ValueError("Compte introuvable")
        return {
            "account_id": account_id,
            "period": f"{year}-{month:02d}",
            "download_url": f"/api/banking/statements/{account_id}/{year}/{month:02d}.pdf",
        }


documents_service = DocumentsService()
