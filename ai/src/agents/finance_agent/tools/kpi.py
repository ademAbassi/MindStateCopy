import json
import os
from datetime import datetime
from typing import List, Dict, Any, Union

import pandas as pd
from pydantic import BaseModel, Field, validator

from langchain_core.tools import StructuredTool

from ..utils.logger import log
from typing import Union, List, Dict, Any, Optional

class FinancialKpiInput(BaseModel):
    """Input schema for calculating financial KPIs from transaction data."""

    file_output: Union[str, List[Dict[str, Any]]] = Field(
        description="Processed financial data. Can be a JSON string with a 'data' key containing the list of transactions, "
                    "or directly a list of transaction dictionaries. "
                    "Each record must include a date field (e.g., 'transaction_date') and an amount field."
    )

    return_dict: bool = Field(
        default=False,
        description="If True, return the KPIs as a Python dictionary instead of a JSON string. "
                    "Use only when calling from code, not from the agent."
    )

    @validator("file_output")
    def validate_file_output(cls, v):
        if isinstance(v, str):
            try:
                data = json.loads(v)
                records = data.get("data")
                if not isinstance(records, list):
                    raise ValueError("JSON must contain 'data' key with a list of records")
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON string: {e}")
        elif isinstance(v, list):
            if not v:
                raise ValueError("Transaction list cannot be empty")
            if not all(isinstance(item, dict) for item in v):
                raise ValueError("All items must be dictionaries")
        else:
            raise ValueError("file_output must be JSON string or list of dicts")
        return v

def calculate_financial_kpis_func(
    file_output: Union[str, List[Dict[str, Any]]] = Field(default=None),
    return_dict: bool = False,
) -> str:
    """
    Calcule les KPI financiers.
    Si `file_output` n'est pas fourni et qu'un agent est passé → utilise les données déjà chargées.
    """
    try:
        log.info("Starting financial KPI calculation from provided data")

        if isinstance(file_output, str):
            records = json.loads(file_output).get("data", [])        
        else:
            records = file_output

        if not records:
            return "Error: No transaction records found"

        df = pd.DataFrame(records)

        # Recherche flexible des colonnes
        date_col = next((c for c in df.columns if "date" in c.lower()), None)
        amount_col = next((c for c in df.columns if "amount" in c.lower()), None)

        if not date_col or not amount_col:
            return f"Error: Missing required columns (date: {date_col}, amount: {amount_col})"

        df["transaction_date_dt"] = pd.to_datetime(df[date_col], errors="coerce")
        df = df.dropna(subset=["transaction_date_dt"]).copy()
        if df.empty:
            return "Error: No valid dates found"

        df["amount_num"] = pd.to_numeric(df[amount_col], errors="coerce")
        df = df.dropna(subset=["amount_num"]).copy()
        if df.empty:
            return "Error: No valid amounts found"

        today = datetime.today()
        df["year"] = df["transaction_date_dt"].dt.year
        df["month"] = df["transaction_date_dt"].dt.month
        current_year, current_month = today.year, today.month

        # KPI Core
        total_transactions = len(df)
        total_revenue = df[df["amount_num"] > 0]["amount_num"].sum()
        total_expenses = -df[df["amount_num"] < 0]["amount_num"].sum()
        net_profit = total_revenue - total_expenses
        profit_margin = round((net_profit / total_revenue) * 100, 2) if total_revenue else 0.0
        avg_transaction = round(df["amount_num"].abs().mean(), 2)

        # YTD / MTD
        ytd_df = df[df["year"] == current_year]
        mtd_df = ytd_df[ytd_df["month"] == current_month]

        ytd_revenue = ytd_df[ytd_df["amount_num"] > 0]["amount_num"].sum()
        ytd_expenses = -ytd_df[ytd_df["amount_num"] < 0]["amount_num"].sum()
        ytd_profit = ytd_revenue - ytd_expenses

        mtd_revenue = mtd_df[mtd_df["amount_num"] > 0]["amount_num"].sum()
        mtd_expenses = -mtd_df[mtd_df["amount_num"] < 0]["amount_num"].sum()
        mtd_profit = mtd_revenue - mtd_expenses

        # Breakdowns
        top_expenses = (
            df[df["amount_num"] < 0]
            .groupby("category")["amount_num"].sum().abs()
            .nlargest(5).round(2)
            .to_dict()
            if "category" in df.columns else {}
        )

        revenue_by_account = (
            df[df["amount_num"] > 0]
            .groupby("account")["amount_num"].sum()
            .round(2)
            .to_dict()
            if "account" in df.columns else {}
        )

        kpis = {
            "total_transactions": int(total_transactions),
            "total_revenue": round(float(total_revenue), 2),
            "total_expenses": round(float(total_expenses), 2),
            "net_profit": round(float(net_profit), 2),
            "profit_margin_percent": profit_margin,
            "average_transaction_size": avg_transaction,
            "ytd_revenue": round(float(ytd_revenue), 2),
            "ytd_expenses": round(float(ytd_expenses), 2),
            "ytd_profit": round(float(ytd_profit), 2),
            "mtd_revenue": round(float(mtd_revenue), 2),
            "mtd_expenses": round(float(mtd_expenses), 2),
            "mtd_profit": round(float(mtd_profit), 2),
            "top_5_expense_categories": top_expenses,
            "revenue_by_account": revenue_by_account,
            "calculation_date": today.strftime("%Y-%m-%d"),
        }

        result = kpis if return_dict else json.dumps(kpis, indent=2)
        log.info(f"KPIs calculated: net profit = {net_profit:.2f}")
        return result

    except Exception as e:
        log.exception(f"KPI calculation failed: {e}")
        return f"Error calculating KPIs: {str(e)}"


calculate_financial_kpis_tool = StructuredTool.from_function(
    name="calculate_financial_kpis",
    description="Calculates financial KPIs from transaction data. Requires input data.",
    func=calculate_financial_kpis_func,
    args_schema=FinancialKpiInput,
)