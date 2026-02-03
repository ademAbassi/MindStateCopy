# ai/src/agents/finance_agent/utils/schema_utils.py
"""
Schema awareness utilities for the Finance Agent.
Provides information about available data columns and their types.
"""
from typing import Dict, List, Any
from ..db.db_utils import get_table_schema
from ..utils.logger import log


def get_schema_description() -> str:
    """
    Get a human-readable description of the financial records schema.
    
    Returns:
        Formatted string describing available columns and their purposes
    """
    schema = get_table_schema()
    columns = schema.get("columns", [])
    
    description = """
📊 **Available Financial Data Columns:**

The financial records table contains the following columns:
"""
    
    for col in columns:
        col_name = col['name']
        col_type = col['type']
        nullable = "Optional" if col['nullable'] else "Required"
        
        # Add descriptions for known columns
        descriptions = {
            "id": "Unique record identifier",
            "transaction_date": "Date of the transaction (DateTime)",
            "description": "Transaction description/memo",
            "amount": "Transaction amount (positive for income, negative for expenses)",
            "currency": "Currency code (e.g., USD, EUR)",
            "category": "Transaction category (e.g., Marketing, Salaries, Revenue)",
            "account": "Account name or identifier",
            "file_id": "Reference to the uploaded financial file",
            "created_at": "Timestamp when record was created"
        }
        
        desc = descriptions.get(col_name, "")
        description += f"\n• **{col_name}** ({col_type}) - {nullable}"
        if desc:
            description += f"\n  → {desc}"
    
    description += """

💡 **Common KPI Calculations Possible:**
- Revenue analysis (SUM of positive amounts)
- Expense analysis (SUM of negative amounts)
- Category breakdowns (GROUP BY category)
- Time-based trends (GROUP BY date parts)
- Account analysis (GROUP BY account)
- Transaction counts and averages
- Custom ratios and metrics
"""
    
    return description


def get_available_kpi_categories() -> List[str]:
    """
    Get list of KPI categories that can be calculated.
    
    Returns:
        List of KPI category names
    """
    return [
        "Profitability Metrics",
        "Liquidity Metrics",
        "Efficiency Metrics",
        "Growth Metrics",
        "Risk Metrics",
        "Category Analysis",
        "Time-based Trends",
        "Custom Calculations"
    ]


def validate_kpi_feasibility(kpi_description: str, schema: Dict[str, Any]) -> tuple[bool, str]:
    """
    Check if a requested KPI can be calculated with available data.
    
    Args:
        kpi_description: Natural language KPI description
        schema: Database schema information
        
    Returns:
        Tuple of (is_feasible, explanation)
    """
    columns = {col['name'] for col in schema.get('columns', [])}
    
    # Check for required base columns
    required_base = {'transaction_date', 'amount', 'file_id'}
    if not required_base.issubset(columns):
        missing = required_base - columns
        return False, f"Missing required columns: {', '.join(missing)}"
    
    # Check for specific column requirements based on KPI description
    kpi_lower = kpi_description.lower()
    
    if any(word in kpi_lower for word in ['customer', 'client']) and 'customer' not in str(columns).lower():
        return False, "Customer-related KPIs require customer identification columns (not available)"
    
    if 'inventory' in kpi_lower and 'inventory' not in str(columns).lower():
        return False, "Inventory KPIs require inventory-related columns (not available)"
    
    if 'product' in kpi_lower and 'product' not in str(columns).lower():
        return False, "Product-specific KPIs require product columns (not available)"
    
    # If category-based, check if category column exists
    if any(word in kpi_lower for word in ['category', 'breakdown', 'by type']) and 'category' not in columns:
        return False, "Category-based analysis requires 'category' column (not available)"
    
    # If account-based, check if account column exists
    if 'account' in kpi_lower and 'account' not in columns:
        return False, "Account-based analysis requires 'account' column (not available)"
    
    return True, "KPI can be calculated with available data"


def get_sample_custom_kpis() -> List[Dict[str, str]]:
    """
    Get a list of sample custom KPIs that can be calculated.
    
    Returns:
        List of dictionaries with KPI examples
    """
    return [
        {
            "kpi": "Average transaction value",
            "description": "Mean amount across all transactions",
            "query_hint": "SELECT AVG(amount) FROM financial_records"
        },
        {
            "kpi": "Transaction count by category",
            "description": "Number of transactions in each category",
            "query_hint": "SELECT category, COUNT(*) FROM financial_records GROUP BY category"
        },
        {
            "kpi": "Monthly revenue trend",
            "description": "Revenue by month over time",
            "query_hint": "SELECT DATE_TRUNC('month', transaction_date), SUM(amount) WHERE amount > 0"
        },
        {
            "kpi": "Top expense categories",
            "description": "Highest spending categories",
            "query_hint": "SELECT category, SUM(amount) WHERE amount < 0 ORDER BY SUM(amount)"
        },
        {
            "kpi": "Cash flow by account",
            "description": "Net cash flow per account",
            "query_hint": "SELECT account, SUM(amount) GROUP BY account"
        },
        {
            "kpi": "Expense ratio",
            "description": "Total expenses divided by total revenue",
            "query_hint": "Calculate ratio of negative to positive amounts"
        }
    ]
