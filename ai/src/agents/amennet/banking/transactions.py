"""Transactions domain — history, categorization, spending analysis."""
from __future__ import annotations
from collections import defaultdict
from datetime import datetime, timedelta
from . import _load


class TransactionsService:
    def __init__(self) -> None:
        self._tx = _load("transactions.json")
        self._accounts = _load("accounts.json")

    def list_for_account(self, account_id: str, limit: int = 10) -> list[dict]:
        return list(self._tx.get(account_id, []))[:limit]

    def list_for_user(self, user_id: str, limit: int = 20) -> list[dict]:
        account_ids = [aid for aid, a in self._accounts.items() if a["user_id"] == user_id]
        all_tx: list[dict] = []
        for aid in account_ids:
            for t in self._tx.get(aid, []):
                all_tx.append({**t, "account_id": aid})
        all_tx.sort(key=lambda t: t["date"], reverse=True)
        return all_tx[:limit]

    def spending_summary(self, user_id: str, days: int = 30) -> dict:
        """Aggregates spending by category over the last N days."""
        cutoff = (datetime.now() - timedelta(days=days)).date().isoformat()
        transactions = self.list_for_user(user_id, limit=500)
        recent = [t for t in transactions if t["date"] >= cutoff and t["amount"] < 0]

        by_category: dict[str, float] = defaultdict(float)
        for t in recent:
            by_category[t.get("category", "autre")] += abs(t["amount"])

        total = sum(by_category.values())
        top = sorted(by_category.items(), key=lambda kv: kv[1], reverse=True)

        return {
            "period_days": days,
            "total_spent": round(total, 3),
            "currency": "TND",
            "by_category": [{"category": k, "amount": round(v, 3), "pct": round(v * 100 / total, 1) if total else 0} for k, v in top],
            "transaction_count": len(recent),
        }

    def detect_anomalies(self, user_id: str) -> list[dict]:
        """Detect unusual spending patterns (simple heuristics; prod = ML model)."""
        current = self.spending_summary(user_id, days=30)
        previous = self.spending_summary(user_id, days=60)
        anomalies: list[dict] = []

        cur_by_cat = {c["category"]: c["amount"] for c in current["by_category"]}
        prev_by_cat = {c["category"]: c["amount"] for c in previous["by_category"]}

        for cat, cur_amount in cur_by_cat.items():
            prev_amount = prev_by_cat.get(cat, 0)
            if prev_amount > 0:
                delta_pct = ((cur_amount - prev_amount / 2) / (prev_amount / 2)) * 100
                if delta_pct > 30:
                    anomalies.append({
                        "category": cat,
                        "current_amount": round(cur_amount, 3),
                        "avg_previous": round(prev_amount / 2, 3),
                        "delta_pct": round(delta_pct, 1),
                        "severity": "high" if delta_pct > 50 else "medium",
                    })
        return anomalies


transactions_service = TransactionsService()
