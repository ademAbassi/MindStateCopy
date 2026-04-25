"""Direct banking endpoints (for non-chat UI paths and audit/admin)."""
from fastapi import APIRouter, Depends, HTTPException

from ..core.auth import require_user
from ..core.audit import audit_log
from ..banking.accounts import accounts_service, AccountNotFound
from ..banking.transactions import transactions_service
from ..banking.cards import cards_service
from ..banking.transfers import transfers_service
from ..banking.loans import loans_service


router = APIRouter(prefix="/api/amennet/banking", tags=["amennet-banking"])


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
