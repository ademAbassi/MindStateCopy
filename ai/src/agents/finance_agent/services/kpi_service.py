import json
import pandas as pd
from datetime import datetime
from typing import List, Dict, Any, Union
from pathlib import Path

from ai.src.agents.finance_agent.utils.logger import log


class KpiService:
    """
    Calculate financial KPIs from a normalized financial file payload.
    Works with output from FileService.process_financial_file().
    """

    def _parse_payload(self,input_data: Union[str, List[Dict]]) -> List[Dict]:
        """Accept JSON string or list of records → return list of dicts."""
        if isinstance(input_data, str):
            try:
                payload = json.loads(input_data)
                if "data" not in payload:
                    raise ValueError("JSON payload missing 'data' key")
                return payload["data"]
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON input: {e}")
        elif isinstance(input_data, list):
            return input_data
        else:
            raise TypeError("input_data must be str (JSON) or List[dict]")

    def calculate_kpis(
        self,
        file_output: Union[str, List[Dict]],
        return_dict: bool = False,
    ) -> Union[str, Dict[str, Any]]:
        """
        Compute KPIs from FileService output.

        Parameters
        ----------
        file_output : str | List[dict]
            Output from FileService.process_financial_file().
            Can be JSON string (default) or list of records.
        return_dict : bool, default False
            If True, return Python dict instead of JSON string.

        Returns
        -------
        str | dict
            JSON string (default) or dict with all KPIs.
        """
        records = self._parse_payload(file_output)
        if not records:
            raise ValueError("No transaction data found.")

        df = pd.DataFrame(records)

        # ------------------------------------------------------------------
        # 1. Parse dates & filter valid rows
        # ------------------------------------------------------------------
        def to_date(s):
            return pd.to_datetime(s, errors="coerce") if pd.notna(s) else pd.NaT

        date_col = next((col for col in df.columns if "date" in col.lower()), None)
        if not date_col:
            raise ValueError("No date column found (expected 'transaction_date' or similar)")

        df["transaction_date_dt"] = df[date_col].apply(to_date)
        df = df[df["transaction_date_dt"].notna()].copy()

        if df.empty:
            raise ValueError("No valid transaction dates found.")

        # ------------------------------------------------------------------
        # 2. Parse amount
        # ------------------------------------------------------------------
        amount_col = next((col for col in df.columns if "amount" in col.lower()), None)
        if not amount_col:
            raise ValueError("No amount column found.")

        df["amount"] = pd.to_numeric(df[amount_col], errors="coerce")
        df = df[df["amount"].notna()].copy()

        if df.empty:
            raise ValueError("No valid transaction amounts found.")

        # ------------------------------------------------------------------
        # 3. Time helpers
        # ------------------------------------------------------------------
        today = datetime.today()
        df["year"] = df["transaction_date_dt"].dt.year
        df["month"] = df["transaction_date_dt"].dt.month
        current_year, current_month = today.year, today.month

        # ------------------------------------------------------------------
        # 4. Core KPIs
        # ------------------------------------------------------------------
        total_transactions = len(df)
        total_revenue = df[df["amount"] > 0]["amount"].sum()
        total_expenses = -df[df["amount"] < 0]["amount"].sum()
        net_profit = total_revenue - total_expenses
        profit_margin = round((net_profit / total_revenue) * 100, 2) if total_revenue else 0.0
        operating_cash_flow = net_profit
        avg_transaction = round(df["amount"].abs().mean(), 2)
        expense_ratio = round((total_expenses / total_revenue) * 100, 2) if total_revenue else 0.0

        # ------------------------------------------------------------------
        # 5. YTD / MTD
        # ------------------------------------------------------------------
        ytd_df = df[df["year"] == current_year]
        mtd_df = ytd_df[ytd_df["month"] == current_month]

        ytd_revenue = ytd_df[ytd_df["amount"] > 0]["amount"].sum()
        ytd_expenses = -ytd_df[ytd_df["amount"] < 0]["amount"].sum()
        ytd_profit = ytd_revenue - ytd_expenses

        mtd_revenue = mtd_df[mtd_df["amount"] > 0]["amount"].sum()
        mtd_expenses = -mtd_df[mtd_df["amount"] < 0]["amount"].sum()
        mtd_profit = mtd_revenue - mtd_expenses

        # ------------------------------------------------------------------
        # 6. Top expenses & revenue by account
        # ------------------------------------------------------------------
        top_expenses = {}
        if "category" in df.columns:
            top_expenses = (
                df[df["amount"] < 0]
                .groupby("category")["amount"]
                .sum()
                .abs()
                .nlargest(5)
                .round(2)
                .to_dict()
            )

        revenue_by_account = {}
        if "account" in df.columns:
            revenue_by_account = (
                df[df["amount"] > 0]
                .groupby("account")["amount"]
                .sum()
                .round(2)
                .to_dict()
            )

        # ------------------------------------------------------------------
        # 7. Final KPI dict
        # ------------------------------------------------------------------
        kpis = {
            "total_transactions": int(total_transactions),
            "total_revenue": round(total_revenue, 2),
            "total_expenses": round(total_expenses, 2),
            "net_profit": round(net_profit, 2),
            "profit_margin_percent": profit_margin,
            "operating_cash_flow": round(operating_cash_flow, 2),
            "average_transaction_size": avg_transaction,
            "expense_ratio_percent": expense_ratio,
            "ytd_revenue": round(ytd_revenue, 2),
            "ytd_expenses": round(ytd_expenses, 2),
            "ytd_profit": round(ytd_profit, 2),
            "mtd_revenue": round(mtd_revenue, 2),
            "mtd_expenses": round(mtd_expenses, 2),
            "mtd_profit": round(mtd_profit, 2),
            "top_5_expense_categories": top_expenses,
            "revenue_by_account": revenue_by_account,
            "calculation_date": today.strftime("%Y-%m-%d"),
        }

        log.info(f"KPIs calculated: {total_transactions} txns, net profit = {net_profit:.2f}")

        if return_dict:
            return kpis
        return json.dumps(kpis, indent=2, ensure_ascii=False)
    
kpi_service = KpiService()
