from langchain_core.tools import tool, StructuredTool
import pandas as pd
import json
import os
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any ,Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator
import urllib.parse
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.units import inch
from io import BytesIO

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ----------------------------------------------------------------------
# 1. Financial data model
# ----------------------------------------------------------------------
class FinancialRecord(BaseModel):
    model_config = ConfigDict(extra="allow", str_strip_whitespace=True)
    transaction_date: datetime | None = None
    description: str | None = None
    amount: float | None = None
    currency: str | None = None
    category: str | None = None
    account: str | None = None

    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, v):
        if v is None or v == "": return None
        try: return float(str(v).replace(",", ""))
        except Exception: raise ValueError(f"Cannot convert '{v}' to float")


# ----------------------------------------------------------------------
# 2. Helper – read Excel/CSV
# ----------------------------------------------------------------------
def _read_excel_or_csv(file_path: str | Path, sheet_name: str) -> pd.DataFrame:
    file_path = Path(file_path)
    try:
        xl = pd.ExcelFile(file_path, engine="openpyxl")
        if sheet_name not in xl.sheet_names:
            raise ValueError(f"Sheet '{sheet_name}' not found.")
        return pd.read_excel(file_path, sheet_name=sheet_name, engine="openpyxl")
    except Exception:
        return pd.read_csv(file_path)


# ----------------------------------------------------------------------
# 3. read_financial_file 
# ----------------------------------------------------------------------
def read_financial_file(
    file_path: str,
    sheet_name: str = "Sheet1",
    return_models: bool = False,
) -> str | tuple[str, List[FinancialRecord]]:
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    df = _read_excel_or_csv(file_path, sheet_name)
    df.columns = [str(c).strip().lower().replace(" ", "_").replace("-", "_") for c in df.columns]
    df = df.replace({pd.NA: None, "": None, "N/A": None, "null": None, "NULL": None})

    payload = {
        "file": os.path.basename(file_path),
        "sheet": sheet_name,
        "total_rows": len(df),
        "columns_found": list(df.columns),
        "data": df.to_dict(orient="records"),
    }
    json_output = json.dumps(payload, indent=2, ensure_ascii=False, default=str)

    if return_models:
        records = [FinancialRecord(**row) for row in payload["data"]]
        return json_output, records
    return json_output


# ----------------------------------------------------------------------
# 4. KPI calculator 
# ----------------------------------------------------------------------
class ReadFinancialFileInput(BaseModel):
    file_path: str = Field(..., description="Path to the uploaded financial file")
    sheet_name: Optional[str] = Field(None, description="Optional sheet name for Excel files")

class CalculateKPIsInput(BaseModel):
    read_excel_output: str = Field(
        ..., description="Full JSON string from read_financial_file"
    )

    @field_validator("read_excel_output")
    def extract_json(cls, v: str):
        import re
        match = re.search(r"(\{.*\})", v, re.DOTALL)
        if not match:
            raise ValueError("No JSON found.")
        return match.group(1)

class FinancialKPIOutput(BaseModel):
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

def calculate_financial_kpis(read_excel_output: str) -> str:
    payload = json.loads(read_excel_output)
    df = pd.DataFrame(payload["data"])

    def to_date(s): return pd.to_datetime(s, errors="coerce") if pd.notna(s) else pd.NaT
    df["transaction_date_dt"] = df.get("transaction_date", pd.Series()).apply(to_date)
    df = df[df["transaction_date_dt"].notna()].copy()
    df["amount"] = pd.to_numeric(df.get("amount", pd.Series()), errors="coerce")
    df = df[df["amount"].notna()].copy()
    if df.empty: raise ValueError("No valid transactions.")

    today = datetime.today()
    df["year"] = df["transaction_date_dt"].dt.year
    df["month"] = df["transaction_date_dt"].dt.month
    current_year, current_month = today.year, today.month

    total_transactions = len(df)
    total_revenue = df[df["amount"] > 0]["amount"].sum()
    total_expenses = -df[df["amount"] < 0]["amount"].sum()
    net_profit = total_revenue - total_expenses
    profit_margin = round((net_profit / total_revenue) * 100, 2) if total_revenue else 0.0
    operating_cash_flow = net_profit
    avg_transaction = round(df["amount"].abs().mean(), 2)
    expense_ratio = round((total_expenses / total_revenue) * 100, 2) if total_revenue else 0.0

    ytd_df = df[df["year"] == current_year]
    mtd_df = ytd_df[ytd_df["month"] == current_month]
    ytd_revenue = ytd_df[ytd_df["amount"] > 0]["amount"].sum()
    ytd_expenses = -ytd_df[ytd_df["amount"] < 0]["amount"].sum()
    ytd_profit = ytd_revenue - ytd_expenses
    mtd_revenue = mtd_df[mtd_df["amount"] > 0]["amount"].sum()
    mtd_expenses = -mtd_df[mtd_df["amount"] < 0]["amount"].sum()
    mtd_profit = mtd_revenue - mtd_expenses

    top_expenses = {}
    if "category" in df.columns:
        top_expenses = df[df["amount"] < 0].groupby("category")["amount"].sum().abs().nlargest(5).round(2).to_dict()

    revenue_by_account = {}
    if "account" in df.columns:
        revenue_by_account = df[df["amount"] > 0].groupby("account")["amount"].sum().round(2).to_dict()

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
    return json.dumps(kpis, indent=2, ensure_ascii=False)


# ----------------------------------------------------------------------
# 5. PDF generation 
# ----------------------------------------------------------------------
class GeneratePDFReportInput(BaseModel):
    kpis_json: str = Field(..., description="JSON string from calculate_financial_kpis")
    title: str = Field(default="Financial KPI Report", description="Report title")

def generate_pdf_report(kpis_json: str, title: str = "Financial KPI Report") -> str:
    """
    Generates PDF and saves it to the path in HRINSIGHT_PDF_PATH (set by agent_f).
    Returns the absolute path.
    """
    data = json.loads(kpis_json)

    # Get path from environment (set by run_agent_from_input)
    pdf_path_str = os.getenv("HRINSIGHT_PDF_PATH")
    if not pdf_path_str:
        raise RuntimeError("HRINSIGHT_PDF_PATH not set. Call from run_agent_from_input.")
    pdf_path = Path(pdf_path_str).resolve()
    pdf_path.parent.mkdir(parents=True, exist_ok=True)


    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=inch, leftMargin=inch)
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle('CustomTitle', parent=styles['Title'], fontSize=18, spaceAfter=30,
                                 textColor=colors.HexColor("#1a5276"), alignment=1)
    bullet_style = ParagraphStyle('Bullet', parent=styles['Normal'], fontSize=11, leading=15,
                                  leftIndent=20, bulletIndent=10)
    section_style = ParagraphStyle('Section', parent=styles['Heading2'], fontSize=14,
                                   spaceBefore=20, spaceAfter=10, textColor=colors.HexColor("#2c3e50"))

    story = []
    story.append(Paragraph(title, title_style))
    story.append(Paragraph(f"<i>Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} (CET)</i>", bullet_style))
    story.append(Spacer(1, 0.3*inch))

    story.append(Paragraph("Key Financial Metrics", section_style))
    for key, value in data.items():
        if isinstance(value, (dict, list)): continue
        label = key.replace("_", " ").title()
        story.append(Paragraph(f"<bullet>•</bullet> <b>{label}:</b> <font color='#2c3e50'>{value}</font>", bullet_style))

    if data.get("top_5_expense_categories"):
        story.append(Spacer(1, 0.3*inch))
        story.append(Paragraph("Top 5 Expense Categories", section_style))
        for cat, amt in data["top_5_expense_categories"].items():
            story.append(Paragraph(f"<bullet>•</bullet> <b>{cat}:</b> {amt:,.2f}", bullet_style))

    if data.get("revenue_by_account"):
        story.append(Spacer(1, 0.3*inch))
        story.append(Paragraph("Revenue by Account", section_style))
        for acc, amt in data["revenue_by_account"].items():
            story.append(Paragraph(f"<bullet>•</bullet> <b>{acc}:</b> {amt:,.2f}", bullet_style))

    doc.build(story)
    buffer.seek(0)
    pdf_path.write_bytes(buffer.read())

    logger.info(f"PDF saved to: {pdf_path}")
    return f"PDF generated at: {pdf_path}"


# ----------------------------------------------------------------------
# 6. StructuredTool wrappers
# ----------------------------------------------------------------------
read_financial_file = StructuredTool.from_function(
    func=read_financial_file,
    name="read_financial_file",
    description="Read CSV/Excel and return JSON",
    args_schema=ReadFinancialFileInput
)

calculate_financial_kpis = StructuredTool.from_function(
    func=calculate_financial_kpis,
    name="calculate_financial_kpis",
    description="Calculate KPIs from read_financial_file JSON",
    args_schema=CalculateKPIsInput,
    output_schema=FinancialKPIOutput,
)

generate_pdf_report = StructuredTool.from_function(
    func=generate_pdf_report,
    name="generate_pdf_report",
    description="Generate PDF from KPIs. Saves to HRINSIGHT_PDF_PATH.",
    args_schema=GeneratePDFReportInput
)