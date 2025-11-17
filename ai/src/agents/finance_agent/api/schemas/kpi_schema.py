from pydantic import BaseModel, Field, validator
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

    @validator("calculation_date", pre=True)
    def parse_date(cls, v):
        from datetime import datetime
        return datetime.strptime(v, "%Y-%m-%d").date() if isinstance(v, str) else v