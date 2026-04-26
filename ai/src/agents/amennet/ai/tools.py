"""Tool registry — exposes banking operations to the LLM as OpenAI-compatible tools.

Each tool has:
- JSON Schema for the LLM
- Python handler with (user_id, **args) signature
- Optional step-up auth requirement (enforced by orchestrator)
"""
from __future__ import annotations
from datetime import datetime, timedelta
from typing import Any, Callable

from ..banking import _load
from ..banking.accounts import accounts_service, AccountNotFound
from ..banking.transactions import transactions_service
from ..banking.cards import cards_service, CardNotFound
from ..banking.transfers import transfers_service, TransferError
from ..banking.loans import loans_service
from ..banking.payments import payments_service, BILLERS, CARRIERS
from ..banking.support import support_service
from ..banking.cheques import cheques_service
from ..banking.documents import documents_service, ATTESTATION_TYPES
from ..banking.fx import fx_service, FX_RATES
from ..banking.standing_orders import standing_orders_service
from ..banking.pdf import (
    build_rib_pdf,
    build_attestation_pdf,
    build_statement_pdf,
    build_statement_csv,
)
from ..services.graph_mail import send_email_with_attachments, Attachment

_USERS = _load("users.json")


Handler = Callable[..., Any]


class Tool:
    def __init__(self, name: str, description: str, schema: dict, handler: Handler, sensitive: bool = False):
        self.name = name
        self.description = description
        self.schema = schema
        self.handler = handler
        self.sensitive = sensitive

    def as_openai_tool(self) -> dict:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.schema,
            },
        }


TOOLS: list[Tool] = []


def tool(name: str, description: str, schema: dict, sensitive: bool = False):
    def decorator(fn: Handler):
        TOOLS.append(Tool(name, description, schema, fn, sensitive))
        return fn
    return decorator


# ========== Consultation ==========

@tool(
    name="get_balance",
    description="Récupère le solde du compte de l'utilisateur. Si account_id n'est pas fourni, utilise le compte courant principal.",
    schema={
        "type": "object",
        "properties": {
            "account_id": {"type": "string", "description": "ID du compte (optionnel, ex: ACC-001)"},
        },
        "required": [],
    },
)
def _get_balance(user_id: str, account_id: str | None = None) -> dict:
    try:
        return accounts_service.get_balance(user_id, account_id)
    except AccountNotFound:
        return {"error": "Compte introuvable"}


@tool(
    name="list_accounts",
    description="Liste tous les comptes du client (courant, épargne).",
    schema={"type": "object", "properties": {}, "required": []},
)
def _list_accounts(user_id: str) -> dict:
    accounts = accounts_service.list_for_user(user_id)
    return {"accounts": [
        {
            "account_id": a["account_id"],
            "label": a["label"],
            "type": a["type"],
            "balance": a["balance"],
            "currency": a["currency"],
        } for a in accounts
    ]}


@tool(
    name="get_transactions",
    description="Récupère les N dernières transactions d'un compte (10 par défaut).",
    schema={
        "type": "object",
        "properties": {
            "account_id": {"type": "string"},
            "limit": {"type": "integer", "default": 10},
        },
        "required": [],
    },
)
def _get_transactions(user_id: str, account_id: str | None = None, limit: int = 10) -> dict:
    if not account_id:
        primary = accounts_service.get_primary(user_id)
        if not primary:
            return {"error": "Aucun compte"}
        account_id = primary["account_id"]
    tx = transactions_service.list_for_account(account_id, limit=limit)
    return {"account_id": account_id, "transactions": tx}


@tool(
    name="get_spending_summary",
    description="Analyse les dépenses sur les N derniers jours, agrégées par catégorie.",
    schema={
        "type": "object",
        "properties": {"days": {"type": "integer", "default": 30}},
        "required": [],
    },
)
def _get_spending_summary(user_id: str, days: int = 30) -> dict:
    return transactions_service.spending_summary(user_id, days)


@tool(
    name="detect_spending_anomalies",
    description="Détecte les catégories où le client dépense anormalement plus que d'habitude.",
    schema={"type": "object", "properties": {}, "required": []},
)
def _detect_anomalies(user_id: str) -> dict:
    return {"anomalies": transactions_service.detect_anomalies(user_id)}


@tool(
    name="generate_rib",
    description="Génère un RIB (Relevé d'Identité Bancaire) pour un compte.",
    schema={
        "type": "object",
        "properties": {"account_id": {"type": "string"}},
        "required": [],
    },
)
def _generate_rib(user_id: str, account_id: str | None = None) -> dict:
    try:
        return accounts_service.generate_rib(user_id, account_id)
    except AccountNotFound:
        return {"error": "Compte introuvable"}


# ========== Transfers ==========

@tool(
    name="list_beneficiaries",
    description="Liste les bénéficiaires enregistrés du client.",
    schema={"type": "object", "properties": {}, "required": []},
)
def _list_beneficiaries(user_id: str) -> dict:
    return {"beneficiaries": transfers_service.list_beneficiaries(user_id)}


@tool(
    name="lookup_beneficiary",
    description="Recherche un bénéficiaire par nom ou IBAN partiel.",
    schema={
        "type": "object",
        "properties": {"query": {"type": "string", "description": "Nom ou IBAN partiel"}},
        "required": ["query"],
    },
)
def _lookup_beneficiary(user_id: str, query: str) -> dict:
    matches = transfers_service.lookup_beneficiary(user_id, query)
    return {"matches": matches, "count": len(matches)}


@tool(
    name="initiate_transfer",
    description=(
        "Lance un virement bancaire. NE PAS appeler sans confirmation explicite du client. "
        "Renvoie tx_ref et demande OTP."
    ),
    schema={
        "type": "object",
        "properties": {
            "beneficiary_id": {"type": "string"},
            "amount": {"type": "number", "minimum": 0.001},
            "currency": {"type": "string", "default": "TND"},
            "reason": {"type": "string"},
            "source_account_id": {"type": "string"},
        },
        "required": ["beneficiary_id", "amount"],
    },
    sensitive=True,
)
def _initiate_transfer(user_id: str, beneficiary_id: str, amount: float,
                       currency: str = "TND", reason: str | None = None,
                       source_account_id: str | None = None) -> dict:
    try:
        return transfers_service.initiate(user_id, beneficiary_id, amount, currency, reason, source_account_id)
    except TransferError as e:
        return {"error": str(e)}


@tool(
    name="confirm_transfer",
    description="Confirme un virement en attente avec le code OTP reçu par SMS.",
    schema={
        "type": "object",
        "properties": {
            "tx_ref": {"type": "string"},
            "otp_code": {"type": "string"},
        },
        "required": ["tx_ref", "otp_code"],
    },
    sensitive=True,
)
def _confirm_transfer(user_id: str, tx_ref: str, otp_code: str) -> dict:
    try:
        return transfers_service.confirm(user_id, tx_ref, otp_code)
    except TransferError as e:
        return {"error": str(e)}


# ========== Cards ==========

@tool(
    name="list_cards",
    description="Liste les cartes bancaires du client.",
    schema={"type": "object", "properties": {}, "required": []},
)
def _list_cards(user_id: str) -> dict:
    cards = cards_service.list_for_user(user_id)
    return {"cards": [{
        "card_id": c["card_id"], "masked_number": c["masked_number"],
        "type": c["type"], "status": c["status"], "expiry": c["expiry"],
    } for c in cards]}


@tool(
    name="block_card",
    description=(
        "Bloque une carte bancaire (perte / vol / suspicion fraude). "
        "Confirme avec le client avant d'appeler."
    ),
    schema={
        "type": "object",
        "properties": {
            "card_id": {"type": "string"},
            "reason": {"type": "string", "enum": ["lost", "stolen", "fraud_suspected", "other"]},
        },
        "required": ["reason"],
    },
    sensitive=True,
)
def _block_card(user_id: str, reason: str, card_id: str | None = None) -> dict:
    try:
        return cards_service.block(user_id, card_id, reason)
    except CardNotFound:
        return {"error": "Carte introuvable"}


# ========== Loans ==========

@tool(
    name="list_loan_products",
    description="Liste les produits de crédit disponibles (auto, perso, immo).",
    schema={"type": "object", "properties": {}, "required": []},
)
def _list_loans(user_id: str) -> dict:
    return {"products": loans_service.list_products()}


@tool(
    name="simulate_loan",
    description="Simule un crédit : mensualité, coût total, intérêts.",
    schema={
        "type": "object",
        "properties": {
            "product_id": {"type": "string", "enum": ["LOAN-AUTO", "LOAN-PERSO", "LOAN-IMMO"]},
            "amount": {"type": "number"},
            "duration_months": {"type": "integer"},
        },
        "required": ["product_id", "amount", "duration_months"],
    },
)
def _simulate_loan(user_id: str, product_id: str, amount: float, duration_months: int) -> dict:
    try:
        return loans_service.simulate(product_id, amount, duration_months)
    except ValueError as e:
        return {"error": str(e)}


@tool(
    name="check_loan_eligibility",
    description=(
        "Vérifie la pré-éligibilité du client à un crédit en se basant sur ses revenus et son ratio d'endettement."
    ),
    schema={
        "type": "object",
        "properties": {
            "product_id": {"type": "string", "enum": ["LOAN-AUTO", "LOAN-PERSO", "LOAN-IMMO"]},
            "amount": {"type": "number"},
            "duration_months": {"type": "integer"},
        },
        "required": ["product_id", "amount", "duration_months"],
    },
)
def _check_loan(user_id: str, product_id: str, amount: float, duration_months: int) -> dict:
    try:
        return loans_service.check_eligibility(user_id, product_id, amount, duration_months)
    except ValueError as e:
        return {"error": str(e)}


# ========== Payments ==========

@tool(
    name="pay_bill",
    description="Paie une facture (STEG, SONEDE, Topnet, Orange). Confirme avant d'appeler.",
    schema={
        "type": "object",
        "properties": {
            "biller_code": {"type": "string", "enum": list(BILLERS.keys())},
            "reference": {"type": "string", "description": "Numéro de référence de la facture"},
            "amount": {"type": "number"},
        },
        "required": ["biller_code", "reference", "amount"],
    },
    sensitive=True,
)
def _pay_bill(user_id: str, biller_code: str, reference: str, amount: float) -> dict:
    try:
        return payments_service.pay_bill(user_id, biller_code, reference, amount)
    except ValueError as e:
        return {"error": str(e)}


@tool(
    name="recharge_mobile",
    description="Recharge un numéro de mobile (Ooredoo, Orange, TT). Confirme avant.",
    schema={
        "type": "object",
        "properties": {
            "carrier": {"type": "string", "enum": list(CARRIERS.keys())},
            "phone": {"type": "string"},
            "amount": {"type": "number", "enum": [5, 10, 20, 50]},
        },
        "required": ["carrier", "phone", "amount"],
    },
    sensitive=True,
)
def _recharge(user_id: str, carrier: str, phone: str, amount: float) -> dict:
    try:
        return payments_service.recharge_mobile(user_id, carrier, phone, amount)
    except ValueError as e:
        return {"error": str(e)}


# ========== Cheques ==========

@tool(
    name="order_chequier",
    description="Commande un nouveau chéquier.",
    schema={
        "type": "object",
        "properties": {
            "account_id": {"type": "string"},
            "nb_formules": {"type": "integer", "enum": [25, 50], "default": 25},
        },
        "required": [],
    },
)
def _order_chequier(user_id: str, account_id: str | None = None, nb_formules: int = 25) -> dict:
    if not account_id:
        primary = accounts_service.get_primary(user_id)
        if not primary:
            return {"error": "Aucun compte"}
        account_id = primary["account_id"]
    return cheques_service.order_chequier(user_id, account_id, nb_formules)


@tool(
    name="oppose_cheque",
    description="Fait opposition sur un chèque (perte, vol, utilisation frauduleuse).",
    schema={
        "type": "object",
        "properties": {
            "cheque_number": {"type": "string"},
            "reason": {"type": "string", "enum": ["perte", "vol", "utilisation_frauduleuse", "redressement_judiciaire"]},
        },
        "required": ["cheque_number", "reason"],
    },
    sensitive=True,
)
def _oppose_cheque(user_id: str, cheque_number: str, reason: str) -> dict:
    try:
        return cheques_service.oppose_cheque(user_id, cheque_number, reason)
    except ValueError as e:
        return {"error": str(e)}


# ========== Documents ==========

@tool(
    name="generate_attestation",
    description="Génère une attestation bancaire (RIB, solde, compte, non-engagement).",
    schema={
        "type": "object",
        "properties": {
            "attestation_type": {"type": "string", "enum": list(ATTESTATION_TYPES.keys())},
            "account_id": {"type": "string"},
        },
        "required": ["attestation_type"],
    },
)
def _attestation(user_id: str, attestation_type: str, account_id: str | None = None) -> dict:
    try:
        return documents_service.generate_attestation(user_id, attestation_type, account_id)
    except ValueError as e:
        return {"error": str(e)}


# ========== FX ==========

@tool(
    name="get_fx_rates",
    description="Récupère les cours de change indicatifs du dinar (EUR, USD, GBP, etc.).",
    schema={"type": "object", "properties": {}, "required": []},
)
def _fx_rates(user_id: str) -> dict:
    return fx_service.rates()


@tool(
    name="convert_currency",
    description="Convertit un montant entre deux devises.",
    schema={
        "type": "object",
        "properties": {
            "amount": {"type": "number"},
            "from_currency": {"type": "string"},
            "to_currency": {"type": "string"},
        },
        "required": ["amount", "from_currency", "to_currency"],
    },
)
def _convert(user_id: str, amount: float, from_currency: str, to_currency: str) -> dict:
    try:
        return fx_service.convert(amount, from_currency, to_currency)
    except ValueError as e:
        return {"error": str(e)}


# ========== Standing Orders ==========

@tool(
    name="create_standing_order",
    description="Crée un virement permanent (mensuel / hebdo / trimestriel).",
    schema={
        "type": "object",
        "properties": {
            "beneficiary_id": {"type": "string"},
            "amount": {"type": "number"},
            "frequency": {"type": "string", "enum": ["monthly", "weekly", "quarterly"]},
            "start_date": {"type": "string", "description": "YYYY-MM-DD"},
            "end_date": {"type": "string"},
        },
        "required": ["beneficiary_id", "amount", "frequency", "start_date"],
    },
    sensitive=True,
)
def _create_standing(user_id: str, beneficiary_id: str, amount: float, frequency: str,
                     start_date: str, end_date: str | None = None) -> dict:
    try:
        return standing_orders_service.create(user_id, beneficiary_id, amount, frequency, start_date, end_date)
    except ValueError as e:
        return {"error": str(e)}


# ========== Support ==========

@tool(
    name="open_ticket",
    description="Ouvre une réclamation / ticket support.",
    schema={
        "type": "object",
        "properties": {
            "subject": {"type": "string"},
            "description": {"type": "string"},
            "category": {"type": "string", "enum": ["fraude", "transaction", "carte", "credit", "general"]},
        },
        "required": ["subject", "description"],
    },
)
def _ticket(user_id: str, subject: str, description: str, category: str = "general") -> dict:
    return support_service.open_ticket(user_id, subject, description, category)


@tool(
    name="book_appointment",
    description="Prend RDV en agence Amen Bank.",
    schema={
        "type": "object",
        "properties": {
            "branch": {"type": "string"},
            "date": {"type": "string", "description": "YYYY-MM-DD"},
            "time_slot": {"type": "string", "description": "ex: 10:00-10:30"},
            "reason": {"type": "string"},
        },
        "required": ["branch", "date", "time_slot", "reason"],
    },
)
def _rdv(user_id: str, branch: str, date: str, time_slot: str, reason: str) -> dict:
    return support_service.book_appointment(user_id, branch, date, time_slot, reason)


@tool(
    name="escalate_to_human",
    description="Transfère la conversation vers un conseiller Amen Bank humain.",
    schema={
        "type": "object",
        "properties": {"context": {"type": "string"}},
        "required": ["context"],
    },
)
def _escalate(user_id: str, context: str) -> dict:
    return support_service.escalate_to_human(user_id, context)


# ========== Email ==========

# Document type IDs accepted by send_documents_by_email.
# Each maps to a generator that produces (filename, content_bytes, content_type).
_DOC_KIND_LABELS = {
    "rib": "RIB (Relevé d'Identité Bancaire)",
    "statement_pdf_30d": "Relevé de compte PDF — 30 derniers jours",
    "statement_pdf_90d": "Relevé de compte PDF — 3 derniers mois",
    "statement_pdf_all": "Relevé de compte PDF — historique complet",
    "statement_csv_30d": "Relevé de compte CSV — 30 derniers jours",
    "statement_csv_90d": "Relevé de compte CSV — 3 derniers mois",
    "statement_csv_all": "Relevé de compte CSV — historique complet",
    "attestation_rib": "Attestation de RIB",
    "attestation_solde": "Attestation de solde",
    "attestation_compte": "Attestation d'existence de compte",
    "attestation_non_engagement": "Attestation de non-engagement",
}


def _filter_txs_by_period(txs: list[dict], period: str) -> tuple[list[dict], str]:
    """period: '30d' | '90d' | 'all' → (filtered, human label)."""
    if period == "all":
        return txs, "tout l'historique"
    days = 30 if period == "30d" else 90
    cutoff = (datetime.now() - timedelta(days=days)).date().isoformat()
    return [t for t in txs if t.get("date", "") >= cutoff], f"{days} derniers jours"


def _build_attachment_for(kind: str, user_id: str, account: dict, holder: str) -> Attachment | dict:
    """Generate one attachment for the given document kind. Returns {error: ...} on failure."""
    acc_id = account["account_id"]

    if kind == "rib":
        return Attachment(
            filename=f"RIB_{acc_id}.pdf",
            content_bytes=build_rib_pdf(account, holder),
            content_type="application/pdf",
        )

    if kind.startswith("statement_pdf_") or kind.startswith("statement_csv_"):
        period = kind.rsplit("_", 1)[-1]  # 30d / 90d / all
        all_tx = transactions_service.list_for_account(acc_id, limit=500)
        filtered, label = _filter_txs_by_period(all_tx, period)
        if kind.startswith("statement_pdf_"):
            return Attachment(
                filename=f"releve_{acc_id}_{period}.pdf",
                content_bytes=build_statement_pdf(account, holder, filtered, label),
                content_type="application/pdf",
            )
        # CSV branch
        csv_str = build_statement_csv(account, filtered)
        return Attachment(
            filename=f"releve_{acc_id}_{period}.csv",
            content_bytes=csv_str.encode("utf-8"),
            content_type="text/csv; charset=utf-8",
        )

    if kind in ATTESTATION_TYPES:
        # Persist a doc_id so the user could also re-download via the web UI.
        meta = documents_service.generate_attestation(user_id, kind, acc_id)
        pdf_bytes = build_attestation_pdf(
            attestation_type=kind,
            document_id=meta["document_id"],
            account=account,
            holder_full_name=holder,
        )
        return Attachment(
            filename=f"{meta['document_id']}.pdf",
            content_bytes=pdf_bytes,
            content_type="application/pdf",
        )

    return {"error": f"Type de document inconnu: {kind!r}"}


@tool(
    name="send_documents_by_email",
    description=(
        "Envoie un ou plusieurs documents bancaires (RIB, attestations, relevés PDF/CSV) "
        "par e-mail au client. Par défaut, l'e-mail est envoyé à l'adresse enregistrée "
        "du client; un autre destinataire peut être précisé. Utilisez ce tool quand le "
        "client demande explicitement de recevoir un document par e-mail. "
        "Confirmez le destinataire avec le client avant l'envoi si vous l'envoyez à une "
        "adresse autre que la sienne."
    ),
    schema={
        "type": "object",
        "properties": {
            "document_types": {
                "type": "array",
                "minItems": 1,
                "maxItems": 6,
                "items": {
                    "type": "string",
                    "enum": list(_DOC_KIND_LABELS.keys()),
                },
                "description": (
                    "Liste des documents à joindre. Valeurs possibles: "
                    "rib, statement_pdf_30d, statement_pdf_90d, statement_pdf_all, "
                    "statement_csv_30d, statement_csv_90d, statement_csv_all, "
                    "attestation_rib, attestation_solde, attestation_compte, "
                    "attestation_non_engagement."
                ),
            },
            "account_id": {
                "type": "string",
                "description": "Compte source (optionnel — défaut: compte principal du client).",
            },
            "recipient_email": {
                "type": "string",
                "description": (
                    "Adresse e-mail destinataire (optionnel — défaut: e-mail du client). "
                    "Utilisez l'adresse fournie par le client si différent."
                ),
            },
            "subject": {
                "type": "string",
                "description": "Sujet personnalisé de l'e-mail (optionnel).",
            },
            "message": {
                "type": "string",
                "description": (
                    "Corps personnalisé de l'e-mail en français (optionnel). "
                    "Si omis, un message courtois par défaut est utilisé."
                ),
            },
        },
        "required": ["document_types"],
    },
)
def _send_documents_by_email(
    user_id: str,
    document_types: list[str],
    account_id: str | None = None,
    recipient_email: str | None = None,
    subject: str | None = None,
    message: str | None = None,
) -> dict:
    # Resolve account
    try:
        if account_id:
            acc = accounts_service.get(account_id)
            if acc.get("user_id") != user_id:
                return {"status": "error", "message": "Compte non autorisé."}
        else:
            acc = accounts_service.get_primary(user_id)
            if not acc:
                return {"status": "error", "message": "Aucun compte trouvé pour ce client."}
    except AccountNotFound:
        return {"status": "error", "message": "Compte introuvable."}

    # Resolve user info (full name + default e-mail)
    user = _USERS.get(user_id) or {}
    holder = user.get("full_name", user_id)
    default_email = user.get("email")

    to = (recipient_email or default_email or "").strip()
    if not to or "@" not in to:
        return {
            "status": "error",
            "message": (
                "Aucune adresse e-mail valide. Veuillez préciser l'adresse du destinataire."
            ),
        }

    # Build attachments
    attachments: list[Attachment] = []
    labels: list[str] = []
    for kind in document_types:
        result = _build_attachment_for(kind, user_id, acc, holder)
        if isinstance(result, dict) and result.get("error"):
            return {"status": "error", "message": result["error"]}
        attachments.append(result)  # type: ignore[arg-type]
        labels.append(_DOC_KIND_LABELS.get(kind, kind))

    # Compose subject + body
    final_subject = subject or (
        f"Vos documents Amen Bank — {holder}"
        if len(attachments) > 1
        else f"Votre document Amen Bank — {labels[0]}"
    )

    if message:
        body = message
    else:
        body_lines = [
            f"Bonjour {holder.split()[0] if holder else ''},",
            "",
            "Veuillez trouver ci-joint le document que vous avez demandé:"
            if len(attachments) == 1
            else "Veuillez trouver ci-joint les documents que vous avez demandés:",
            "",
        ]
        for label in labels:
            body_lines.append(f"• {label}")
        body_lines += [
            "",
            "Pour toute question concernant ces documents, n'hésitez pas à me contacter via "
            "votre Espace client Amennet.",
            "",
            "Cordialement,",
            "Amen Assistant",
        ]
        body = "\n".join(body_lines)

    result = send_email_with_attachments(
        to=to,
        subject=final_subject,
        body=body,
        attachments=attachments,
    )

    # Surface a stable shape for the LLM regardless of success/failure.
    return {
        "status": result.get("status"),
        "sent_to": result.get("sent_to", to),
        "subject": final_subject,
        "documents": labels,
        "message": result.get("message"),
        **({"code": result["code"]} if "code" in result else {}),
    }


# ========== Registry helpers ==========

def openai_tool_list() -> list[dict]:
    return [t.as_openai_tool() for t in TOOLS]


def tool_by_name(name: str) -> Tool | None:
    return next((t for t in TOOLS if t.name == name), None)
