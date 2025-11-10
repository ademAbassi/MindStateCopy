from langchain_core.tools import tool
import pandas as pd
import json
import os
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ValidationError
import logging
from datetime import datetime , date
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.units import inch
from pathlib import Path
from pydantic import BaseModel, ConfigDict, field_validator
import urllib.parse


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)



# ----------------------------------------------------------------------
# 1. Financial data model (Pydantic V2)
# ----------------------------------------------------------------------
class FinancialRecord(BaseModel):
    """One row of the financial CSV / Excel sheet."""
    model_config = ConfigDict(
        extra="allow",          # keep any extra columns that appear in the file
        str_strip_whitespace=True,
    )

    # ---- Core fields (adjust / extend as needed) -------------------------
    transaction_date: date | None = None
    description: str | None = None
    amount: float | None = None
    currency: str | None = None
    category: str | None = None
    account: str | None = None

    # ---- Example of a simple validator (optional) -----------------------
    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, v):
        if v is None or v == "":
            return None
        try:
            # Accept strings like "1,234.56" or "1234.56"
            return float(str(v).replace(",", ""))
        except Exception:
            raise ValueError(f"Cannot convert '{v}' to float")


# ----------------------------------------------------------------------
# 2. Helper – read Excel *or* CSV 
# ----------------------------------------------------------------------
def _read_excel_or_csv(file_path: str | Path, sheet_name: str) -> pd.DataFrame:
    file_path = Path(file_path)

    # 1. Try real Excel first
    try:
        xl = pd.ExcelFile(file_path, engine="openpyxl")
        if sheet_name not in xl.sheet_names:
            raise ValueError(f"Sheet '{sheet_name}' not found. Available: {xl.sheet_names}")
        return pd.read_excel(file_path, sheet_name=sheet_name, engine="openpyxl")
    except Exception as e_excel:
        # 2. Fallback to CSV (ignore the .xlsx extension)
        try:
            return pd.read_csv(file_path)
        except Exception as e_csv:
            raise ValueError(
                f"Failed to read as Excel ({e_excel}) and as CSV ({e_csv})."
            ) from None


# ----------------------------------------------------------------------
# 3. Public function – returns JSON string + optional list of Pydantic models
# ----------------------------------------------------------------------
def read_financial_file(
    file_path: str,
    sheet_name: str = "Sheet1",          # CSV files ignore this
    return_models: bool = False,         # set True → list[FinancialRecord]
) -> str | tuple[str, List[FinancialRecord]]:
    """
    Reads a financial CSV/Excel file and returns a JSON string.
    If `return_models=True`, also returns a list of validated `FinancialRecord` objects.
    """
    # ---- Basic validation -------------------------------------------------
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    # ---- Load data --------------------------------------------------------
    df = _read_excel_or_csv(file_path, sheet_name)

    # ---- Normalise column names (lower-case, underscores) ----------------
    df.columns = [
        str(c).strip().lower().replace(" ", "_").replace("-", "_")
        for c in df.columns
    ]

    # ---- Clean obvious nulls -----------------------------------------------
    df = df.replace({pd.NA: None, "": None, "N/A": None, "null": None, "NULL": None})

    # ---- Build JSON payload ------------------------------------------------
    payload: dict[str, Any] = {
        "file": os.path.basename(file_path),
        "sheet": sheet_name if sheet_name in (df.columns if isinstance(df, pd.DataFrame) else []) else "N/A",
        "total_rows": len(df),
        "columns_found": list(df.columns),
        "data": df.to_dict(orient="records"),
    }

    json_output = json.dumps(payload, indent=2, ensure_ascii=False, default=str)

    # ---- Optional: validate each row with the Pydantic model ---------------
    if return_models:
        records = [FinancialRecord(**row) for row in payload["data"]]
        return json_output, records

    return json_output


import re
from pydantic import BaseModel, Field, validator

class CalculateKPIsInput(BaseModel):
    read_excel_output: str = Field(..., description="Full JSON string from read_financial_file")

    @field_validator("read_excel_output")
    def extract_json(cls, v):
        match = re.search(r"(\{.*\})", v, re.DOTALL)
        if not match:
            raise ValueError("No JSON found in input. Pass the full output from read_financial_file.")
        return match.group(1)
    
class FinancialKPIOutput(BaseModel):
        """Schema exposed to the LLM."""
        total_transactions: int
        total_revenue: float
        total_expenses: float
        net_profit: float
        profit_margin_percent: float
        operating_cash_flow: float
        average_transaction_size: float
        expense_ratio_percent: float
        ytd_revenue: float
        ytd_expenses: float
        ytd_profit: float
        mtd_revenue: float
        mtd_expenses: float
        mtd_profit: float
        top_5_expense_categories: Dict[str, float]
        revenue_by_account: Dict[str, float]
        calculation_date: str

# ------------------------------------------------------------------
# 1. KPI calculator – works with the JSON output of read_financial_file()
# ------------------------------------------------------------------
def calculate_financial_kpis(read_excel_output: str) -> str:
    """
    Calculate **financial KPIs** from the JSON output of read_financial_file().

    Expected columns (after normalisation):
        transaction_date, description, amount, currency, category, account
    (extra columns are ignored)

    Args:
        read_excel_output (str): JSON string returned by read_financial_file()

    Returns:
        str: JSON with KPI results
    """
    # ------------------------------------------------------------------
    # 1. Parse input
    # ------------------------------------------------------------------
    try:
        payload: Dict[str, Any] = json.loads(read_excel_output)
    except json.JSONDecodeError as e:
        raise ValueError(f"Invalid JSON from read_financial_file: {e}")

    if "data" not in payload:
        raise ValueError("Missing 'data' field in read_financial_file output")

    df = pd.DataFrame(payload["data"])

    # ------------------------------------------------------------------
    # 2. Helper: safe date conversion
    # ------------------------------------------------------------------
    def to_date(s):
        if pd.isna(s) or s is None:
            return pd.NaT
        return pd.to_datetime(s, errors="coerce")

    df["transaction_date_dt"] = df.get("transaction_date", pd.Series()).apply(to_date)

    # Keep only rows with a valid date & numeric amount
    df = df[df["transaction_date_dt"].notna()].copy()
    df["amount"] = pd.to_numeric(df.get("amount", pd.Series()), errors="coerce")
    df = df[df["amount"].notna()].copy()

    if df.empty:
        raise ValueError("No valid transactions with date & amount found.")

    today = datetime.today()
    current_year = today.year
    current_month = today.month

    # ------------------------------------------------------------------
    # 3. Core calculations
    # ------------------------------------------------------------------
    total_transactions = len(df)
    total_revenue = df[df["amount"] > 0]["amount"].sum()
    total_expenses = -df[df["amount"] < 0]["amount"].sum()
    net_profit = total_revenue - total_expenses

    # ---- Profitability ------------------------------------------------
    profit_margin = round((net_profit / total_revenue) * 100, 2) if total_revenue else 0.0

    # ---- Cash-flow ----------------------------------------------------
    # Simple operating cash-flow = revenue – expenses (no accruals)
    operating_cash_flow = net_profit

    # ---- YTD / MTD ----------------------------------------------------
    df["year"] = df["transaction_date_dt"].dt.year
    df["month"] = df["transaction_date_dt"].dt.month

    ytd_df = df[df["year"] == current_year]
    mtd_df = ytd_df[ytd_df["month"] == current_month]

    ytd_revenue = ytd_df[ytd_df["amount"] > 0]["amount"].sum()
    ytd_expenses = -ytd_df[ytd_df["amount"] < 0]["amount"].sum()
    ytd_profit = ytd_revenue - ytd_expenses

    mtd_revenue = mtd_df[mtd_df["amount"] > 0]["amount"].sum()
    mtd_expenses = -mtd_df[mtd_df["amount"] < 0]["amount"].sum()
    mtd_profit = mtd_revenue - mtd_expenses

    # ---- Expense ratio ------------------------------------------------
    expense_ratio = round((total_expenses / total_revenue) * 100, 2) if total_revenue else 0.0

    # ---- Average transaction size --------------------------------------
    avg_transaction = round(df["amount"].abs().mean(), 2)

    # ---- Top 5 expense categories --------------------------------------
    expense_df = df[df["amount"] < 0].copy()
    if "category" in expense_df.columns:
        top_expenses = (
            expense_df.groupby("category")["amount"]
            .sum()
            .abs()
            .nlargest(5)
            .round(2)
            .to_dict()
        )
    else:
        top_expenses = {}

    # ---- Revenue by account (optional) ---------------------------------
    if "account" in df.columns:
        revenue_by_account = (
            df[df["amount"] > 0]
            .groupby("account")["amount"]
            .sum()
            .round(2)
            .to_dict()
        )
    else:
        revenue_by_account = {}

    # ------------------------------------------------------------------
    # 4. Build KPI dictionary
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

    logger.info(f"Financial KPIs calculated: {kpis}")
    return json.dumps(kpis, indent=2, ensure_ascii=False)


# tools_f.py
from pydantic import BaseModel, Field
from typing import List, Dict, Any
from langchain_core.tools import StructuredTool

class ReadFinancialFileInput(BaseModel):
    file_path: str = Field(..., description="Full path to the financial file (CSV or Excel)")
    sheet_name: str = Field("Sheet1", description="Sheet name (ignored for CSV)")

class ReadFinancialFileOutput(BaseModel):
    file: str
    sheet: str
    total_rows: int
    columns_found: List[str]
    data: List[Dict[str, Any]]


read_financial_file = StructuredTool.from_function(
    func=read_financial_file, 
    name="read_financial_file",
    description="Read a financial CSV or Excel file from disk and return JSON.",
    args_schema=ReadFinancialFileInput,
    output_schema=ReadFinancialFileOutput  
)

calculate_financial_kpis = StructuredTool.from_function(
    func=calculate_financial_kpis,
    name="calculate_hr_kpis",
    description="Calculates KPIs from JSON output of read_hr_excel.",
    args_schema=CalculateKPIsInput,
    output_schema=FinancialKPIOutput
)

class KPIOutput(BaseModel):
    total_employees: int
    turnover_rate_percent: float
    average_tenure_years: float
    average_absences_days: float
    average_satisfaction_score: float
    average_salary: int
    remote_ratio_percent: float
    new_hires_last_12_months: int
    new_hire_rate_percent: float
    headcount_by_department: Dict[str, int]



from langchain_core.tools import tool
import json
import base64
from io import BytesIO
from datetime import datetime
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.units import inch
from pathlib import Path


class GeneratePDFReportInput(BaseModel):
    kpis_json: str = Field(
        ...,
        description="JSON string output from calculate_financial_kpis(). Contains Financial KPI metrics ."
    )
    title: str = Field(
        default="Financial KPI Report",
        description="Title to display at the top of the PDF report."
    )

from pathlib import Path



def generate_pdf_report(kpis_json: str, title: str = "Financial KPI Report") -> str:
    data = json.loads(kpis_json)

    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=1*inch, leftMargin=1*inch)
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        'CustomTitle', parent=styles['Title'], fontSize=18, spaceAfter=30,
        textColor=colors.HexColor("#1a5276"), alignment=1
    )
    bullet_style = ParagraphStyle(
        'Bullet', parent=styles['Normal'], fontSize=11, leading=15,
        leftIndent=20, bulletIndent=10
    )
    section_style = ParagraphStyle(
        'Section', parent=styles['Heading2'], fontSize=14,
        spaceBefore=20, spaceAfter=10, textColor=colors.HexColor("#2c3e50")
    )

    story = []
    story.append(Paragraph(title, title_style))
    story.append(Paragraph(f"<i>Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} (CET)</i>", bullet_style))
    story.append(Spacer(1, 0.3*inch))

    # Simple KPIs
    story.append(Paragraph("Key Financial Metrics", section_style))
    for key, value in data.items():
        if isinstance(value, (dict, list)): continue
        label = key.replace("_", " ").title()
        text = f"<bullet>•</bullet> <b>{label}:</b> <font color='#2c3e50'>{value}</font>"
        story.append(Paragraph(text, bullet_style))

    # Top Expenses
    if data.get("top_5_expense_categories"):
        story.append(Spacer(1, 0.3*inch))
        story.append(Paragraph("Top 5 Expense Categories", section_style))
        for cat, amt in data["top_5_expense_categories"].items():
            text = f"<bullet>•</bullet> <b>{cat}:</b> {amt:,.2f}"
            story.append(Paragraph(text, bullet_style))

    # Revenue by Account
    if data.get("revenue_by_account"):
        story.append(Spacer(1, 0.3*inch))
        story.append(Paragraph("Revenue by Account", section_style))
        for acc, amt in data["revenue_by_account"].items():
            text = f"<bullet>•</bullet> <b>{acc}:</b> {amt:,.2f}"
            story.append(Paragraph(text, bullet_style))

    doc.build(story)
    buffer.seek(0)

    # Save PDF
    output_dir = Path(__file__).resolve().parents[3] / "outputs"  
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / "financial_kpi_report.pdf"
    output_path.write_bytes(buffer.read())

    return f"PDF report generated and saved to: {output_path.resolve()}"

generate_pdf_report = StructuredTool.from_function(
    func=generate_pdf_report,
    name="generate_pdf_report",
    description=(
        "Generates a clean PDF report from the JSON output of calculate_financial_kpis(). "
        "Returns a base64-encoded PDF as a data URI. Use this as the final step."
    ),
    args_schema=GeneratePDFReportInput
)

if __name__ == "__main__":

    # 1. Read the file
    json_str = read_financial_file(
    r"C:\Users\MSI\project\MindState\app\ai\src\Agents\HRInsightAgent\test_transactions_libya_2025.xlsx"
    )

# 2.  Calculate KPIs
    kpi_json = calculate_financial_kpis(json_str)
    print(kpi_json)
    
    print("\nStep 2: Generating PDF report...")
    result = generate_pdf_report(kpi_json)
    print(result)

    pdf_path = Path("outputs/financial_kpi_report.pdf").resolve()
    # Convert Windows path → file:// URL (forward slashes + URL-encoding)
    file_url = "file://" + urllib.parse.quote(str(pdf_path).replace("\\", "/"))
    print("\nDone! Open the PDF (click the link in a terminal that supports it):")
    print(f"   {file_url}")



