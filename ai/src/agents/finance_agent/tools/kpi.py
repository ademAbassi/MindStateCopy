import json
import os
from datetime import datetime
from typing import List, Dict, Any, Union

import pandas as pd
from pydantic import BaseModel, Field, validator

from langchain_core.tools import StructuredTool

from ..utils.logger import log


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
    file_output: Union[str, List[Dict[str, Any]]],
    return_dict: bool = False
) -> str:
    """Calculate comprehensive financial KPIs (revenue, profit, YTD/MTD, margins, top expenses, etc.)"""
    try:
        log.info("Starting financial KPI calculation")

        # Parse input
        if isinstance(file_output, str):
            payload = json.loads(file_output)
            records = payload.get("data")
            if records is None:
                return "Error: JSON payload must contain 'data' key with transaction list"
        else:
            records = file_output

        if not records:
            return "Error: No transaction records provided"

        df = pd.DataFrame(records)

        # Find date and amount columns flexibly
        date_col = next((col for col in df.columns if "date" in col.lower()), None)
        amount_col = next((col for col in df.columns if "amount" in col.lower()), None)

        if not date_col or not amount_col:
            return f"Error: Missing required columns (found date: {date_col}, amount: {amount_col})"

        # Clean and parse
        df["transaction_date_dt"] = pd.to_datetime(df[date_col], errors="coerce")
        df = df[df["transaction_date_dt"].notna()].copy()
        if df.empty:
            return "Error: No valid transaction dates found"

        df["amount"] = pd.to_numeric(df[amount_col], errors="coerce")
        df = df[df["amount"].notna()].copy()
        if df.empty:
            return "Error: No valid transaction amounts found"

        today = datetime.today()
        df["year"] = df["transaction_date_dt"].dt.year
        df["month"] = df["transaction_date_dt"].dt.month
        current_year, current_month = today.year, today.month

        # Core KPIs
        total_transactions = len(df)
        total_revenue = df[df["amount"] > 0]["amount"].sum()
        total_expenses = -df[df["amount"] < 0]["amount"].sum()
        net_profit = total_revenue - total_expenses
        profit_margin = round((net_profit / total_revenue) * 100, 2) if total_revenue else 0.0
        avg_transaction = round(df["amount"].abs().mean(), 2)
        expense_ratio = round((total_expenses / total_revenue) * 100, 2) if total_revenue else 0.0

        # YTD / MTD
        ytd_df = df[df["year"] == current_year]
        mtd_df = ytd_df[ytd_df["month"] == current_month]

        ytd_revenue = ytd_df[ytd_df["amount"] > 0]["amount"].sum()
        ytd_expenses = -ytd_df[ytd_df["amount"] < 0]["amount"].sum()
        ytd_profit = ytd_revenue - ytd_expenses

        mtd_revenue = mtd_df[mtd_df["amount"] > 0]["amount"].sum()
        mtd_expenses = -mtd_df[mtd_df["amount"] < 0]["amount"].sum()
        mtd_profit = mtd_revenue - mtd_expenses

        # Optional breakdowns
        top_expenses = (
            df[df["amount"] < 0]
            .groupby("category")["amount"].sum().abs()
            .nlargest(5).round(2)
            .to_dict()
            if "category" in df.columns else {}
        )

        revenue_by_account = (
            df[df["amount"] > 0]
            .groupby("account")["amount"].sum()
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
            "operating_cash_flow": round(float(net_profit), 2),
            "average_transaction_size": avg_transaction,
            "expense_ratio_percent": expense_ratio,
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

        log.info(f"KPIs calculated successfully: {total_transactions} transactions, net profit = {net_profit:.2f}")

        if return_dict:
            return kpis
        else:
            return json.dumps(kpis, indent=2, ensure_ascii=False, default=str)

    except Exception as e:
        log.exception(f"Failed to calculate financial KPIs: {e}")
        return f"Error calculating KPIs: {str(e)}"


calculate_financial_kpis_tool = StructuredTool.from_function(
    name="calculate_financial_kpis",
    description=(
        "Calculate key financial KPIs from processed transaction data (bank statements, accounting exports, etc.). "
        "Returns total revenue, expenses, net profit, profit margin017, YTD/MTD performance, top expense categories, and revenue by account. "
        "Input must contain transaction records with date and amount."
    ),
    func=calculate_financial_kpis_func,
    args_schema=FinancialKpiInput
)