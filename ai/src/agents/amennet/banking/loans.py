"""Loans domain — simulation, pre-eligibility, application."""
from __future__ import annotations
from . import _load
from .accounts import accounts_service
from .transactions import transactions_service


class LoansService:
    def __init__(self) -> None:
        self._products = {p["product_id"]: p for p in _load("loan_products.json")["products"]}

    def list_products(self) -> list[dict]:
        return list(self._products.values())

    def get_product(self, product_id: str) -> dict | None:
        return self._products.get(product_id)

    def simulate(self, product_id: str, amount: float, duration_months: int) -> dict:
        product = self._products.get(product_id)
        if not product:
            raise ValueError(f"Produit inconnu : {product_id}")
        if amount < product["min_amount"] or amount > product["max_amount"]:
            raise ValueError(f"Montant hors bornes [{product['min_amount']} - {product['max_amount']}] TND")
        if duration_months < product["min_duration_months"] or duration_months > product["max_duration_months"]:
            raise ValueError(f"Durée hors bornes [{product['min_duration_months']} - {product['max_duration_months']}] mois")

        monthly_rate = product["annual_rate"] / 12
        if monthly_rate == 0:
            monthly_payment = amount / duration_months
        else:
            monthly_payment = amount * monthly_rate / (1 - (1 + monthly_rate) ** -duration_months)
        total_cost = monthly_payment * duration_months
        total_interest = total_cost - amount
        processing_fee = amount * product["processing_fee_rate"]

        return {
            "product_id": product_id,
            "product_name": product["name"],
            "amount": amount,
            "duration_months": duration_months,
            "annual_rate_pct": round(product["annual_rate"] * 100, 2),
            "monthly_payment": round(monthly_payment, 3),
            "total_cost": round(total_cost, 3),
            "total_interest": round(total_interest, 3),
            "processing_fee": round(processing_fee, 3),
            "currency": "TND",
            "required_documents": product["required_docs"],
        }

    def check_eligibility(self, user_id: str, product_id: str, amount: float, duration_months: int) -> dict:
        """Simple rules-based pre-eligibility. Prod = ML scoring model."""
        simulation = self.simulate(product_id, amount, duration_months)
        monthly_payment = simulation["monthly_payment"]

        salary = self._estimate_monthly_income(user_id)
        debt_ratio = (monthly_payment / salary) if salary > 0 else 1.0
        max_allowed_ratio = 0.40

        eligible = debt_ratio <= max_allowed_ratio and salary > 0

        primary = accounts_service.get_primary(user_id)
        avg_balance_ok = primary and primary["balance"] >= monthly_payment

        score = 0
        if eligible:
            score += 50
        if debt_ratio <= 0.30:
            score += 20
        if avg_balance_ok:
            score += 20
        if salary >= 3000:
            score += 10

        return {
            **simulation,
            "estimated_monthly_income": round(salary, 3),
            "debt_to_income_ratio": round(debt_ratio, 3),
            "max_allowed_ratio": max_allowed_ratio,
            "pre_eligible": eligible,
            "score_100": score,
            "decision_rationale": (
                "Pré-éligibilité validée" if eligible
                else f"Ratio d'endettement trop élevé ({round(debt_ratio * 100, 1)}%)"
            ),
            "next_steps": [
                "Télécharger vos 3 dernières fiches de paie",
                "Prendre RDV en agence pour finalisation",
            ] if eligible else [
                "Réduire le montant ou allonger la durée",
                "Revenir quand vos revenus augmentent",
            ],
        }

    def _estimate_monthly_income(self, user_id: str) -> float:
        tx = transactions_service.list_for_user(user_id, limit=200)
        salaries = [t["amount"] for t in tx if t.get("category") == "salaire" and t["amount"] > 0]
        if not salaries:
            return 0.0
        return sum(salaries) / len(salaries)


loans_service = LoansService()
