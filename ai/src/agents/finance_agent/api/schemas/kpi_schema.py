# ai/src/agents/finance_agent/api/schemas/kpi_schema.py
from pydantic import BaseModel, Field
from typing import Dict
from datetime import date

class KpiResponse(BaseModel):
    total_transactions: int
    total_revenue: float
    total_expenses: float
    net_profit: float
    profit_margin_percent: float
    average_transaction_size: float
    ytd_revenue: float
    mtd_revenue: float
    top_5_expense_categories: Dict[str, float] = Field(default_factory=dict)
    revenue_by_account: Dict[str, float] = Field(default_factory=dict)
    calculation_date: date
    # Les champs bonus de ton KpiService sont aussi acceptés
    operating_cash_flow: float | None = None
    expense_ratio_percent: float | None = None
    ytd_expenses: float | None = None
    ytd_profit: float | None = None
    mtd_expenses: float | None = None
    mtd_profit: float | None = None