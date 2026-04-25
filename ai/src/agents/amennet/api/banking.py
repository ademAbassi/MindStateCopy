"""Direct banking endpoints (for non-chat UI paths and audit/admin)."""
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from ..core.auth import require_user, require_user_flex
from ..core.audit import audit_log
from ..banking import _load
from ..banking.accounts import accounts_service, AccountNotFound
from ..banking.transactions import transactions_service
from ..banking.cards import cards_service
from ..banking.transfers import transfers_service
from ..banking.loans import loans_service
from ..banking.documents import documents_service
from ..banking.pdf import (
    build_rib_pdf,
    build_attestation_pdf,
    build_statement_pdf,
    build_statement_csv,
)


router = APIRouter(prefix="/api/amennet/banking", tags=["amennet-banking"])

_USERS = _load("users.json")


def _holder_name(user_id: str) -> str:
    user = _USERS.get(user_id) or {}
    return user.get("full_name", user_id)


@router.get("/accounts")
def list_accounts(user=Depends(require_user)):
    return accounts_service.list_for_user(user["user_id"])


@router.get("/accounts/{account_id}/balance")
def balance(account_id: str, user=Depends(require_user)):
    try:
        return accounts_service.get_balance(user["user_id"], account_id)
    except AccountNotFound:
        raise HTTPException(404)


@router.get("/accounts/{account_id}/transactions")
def txs(account_id: str, limit: int = 20, user=Depends(require_user)):
    return transactions_service.list_for_account(account_id, limit)


@router.get("/spending-summary")
def spending(days: int = 30, user=Depends(require_user)):
    return transactions_service.spending_summary(user["user_id"], days)


@router.get("/cards")
def cards(user=Depends(require_user)):
    return cards_service.list_for_user(user["user_id"])


@router.get("/beneficiaries")
def beneficiaries(user=Depends(require_user)):
    return transfers_service.list_beneficiaries(user["user_id"])


@router.get("/loan-products")
def loan_products(user=Depends(require_user)):
    return loans_service.list_products()


@router.get("/audit")
def audit(limit: int = 50, user=Depends(require_user)):
    return audit_log.recent(limit, user["user_id"])


# ─────────────────────────────────────────────────────────────────
# File downloads (RIB, attestations, statements)
# These accept either Authorization header OR ?token= query param so
# they work both with fetch() and with plain <a href> navigations.
# ─────────────────────────────────────────────────────────────────

@router.get("/rib/{account_id}.pdf")
def download_rib(account_id: str, user=Depends(require_user_flex)):
    try:
        acc = accounts_service.get(account_id)
    except AccountNotFound:
        raise HTTPException(404, "Compte introuvable")
    if acc["user_id"] != user["user_id"]:
        raise HTTPException(403, "Non autorisé")
    pdf = build_rib_pdf(acc, _holder_name(user["user_id"]))
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="RIB_{account_id}.pdf"'},
    )


@router.get("/documents/{doc_id}.pdf")
def download_attestation(doc_id: str, user=Depends(require_user_flex)):
    doc = documents_service.get_doc(doc_id)
    if not doc:
        raise HTTPException(404, "Document introuvable ou expiré")
    if doc["user_id"] != user["user_id"]:
        raise HTTPException(403, "Non autorisé")
    try:
        acc = accounts_service.get(doc["account_id"])
    except AccountNotFound:
        raise HTTPException(404, "Compte associé introuvable")

    pdf = build_attestation_pdf(
        attestation_type=doc["attestation_type"],
        document_id=doc_id,
        account=acc,
        holder_full_name=_holder_name(user["user_id"]),
    )
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{doc_id}.pdf"'},
    )


def _filter_by_period(txs: list[dict], period: str) -> tuple[list[dict], str]:
    """period: '30d' | '90d' | 'all'."""
    if period == "all":
        return txs, "Tout l'historique"
    days = 30 if period == "30d" else 90
    cutoff = (datetime.now() - timedelta(days=days)).date().isoformat()
    out = [t for t in txs if t.get("date", "") >= cutoff]
    return out, f"{days} derniers jours"


@router.get("/statements/{account_id}.pdf")
def download_statement_pdf(
    account_id: str,
    period: str = Query("30d", pattern="^(30d|90d|all)$"),
    user=Depends(require_user_flex),
):
    try:
        acc = accounts_service.get(account_id)
    except AccountNotFound:
        raise HTTPException(404, "Compte introuvable")
    if acc["user_id"] != user["user_id"]:
        raise HTTPException(403, "Non autorisé")

    all_txs = transactions_service.list_for_account(account_id, limit=500)
    txs_in_period, period_label = _filter_by_period(all_txs, period)

    pdf = build_statement_pdf(acc, _holder_name(user["user_id"]), txs_in_period, period_label)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="releve_{account_id}.pdf"'},
    )


@router.get("/statements/{account_id}.csv")
def download_statement_csv(
    account_id: str,
    period: str = Query("30d", pattern="^(30d|90d|all)$"),
    user=Depends(require_user_flex),
):
    try:
        acc = accounts_service.get(account_id)
    except AccountNotFound:
        raise HTTPException(404, "Compte introuvable")
    if acc["user_id"] != user["user_id"]:
        raise HTTPException(403, "Non autorisé")

    all_txs = transactions_service.list_for_account(account_id, limit=500)
    txs_in_period, _ = _filter_by_period(all_txs, period)

    csv_str = build_statement_csv(acc, txs_in_period)
    return Response(
        content=csv_str,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="releve_{account_id}.csv"'},
    )
