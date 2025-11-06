from langchain_core.tools import tool
import pandas as pd
import json
import os
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ValidationError
import logging
from datetime import datetime

from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.units import inch

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class HRRecord(BaseModel):
    employee_id: str = Field(..., description="Unique employee identifier")
    hire_date: str = Field(..., description="Hire date in YYYY-MM-DD")
    termination_date: Optional[str] = Field(None, description="Termination date or null")
    absences: Optional[float] = Field(0.0, ge=0, description="Number of absent days")
    satisfaction_score: Optional[float] = Field(None, ge=1, le=5, description="1 to 5 scale")
    role: Optional[str] = Field(None)
    total_days: Optional[float] = Field(None, ge=0, description="Total workdays in period")

    class Config:
        extra = "allow"  # Allow extra fields 

from langchain_core.tools import tool
import pandas as pd
import os
from typing import Optional

file_path = r"C:\Users\MSI\Downloads\app-main\app-main\ai\src\Agents\HRInsightAgent\data\hr_test_october_2025.xlsx"
sheet_name = "HR Data"

@tool
def read_hr_excel(file_path: str) -> str:
    """
    Reads Excel file with sheet 'HR Data'.

    """
    # --- Validate file ---
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")
    if not file_path.lower().endswith(('.xlsx', '.xls')):
        raise ValueError("File must be .xlsx or .xls")

    # --- Load Excel ---
    excel_file = pd.ExcelFile(file_path, engine='openpyxl')

    # --- Enforce sheet ---
    if sheet_name not in excel_file.sheet_names:
        raise ValueError(
            f"Sheet '{sheet_name}' not found in '{os.path.basename(file_path)}'.\n"
            f"Available sheets: {excel_file.sheet_names}"
        )

    # --- Read data ---
    df = pd.read_excel(file_path, sheet_name=sheet_name, engine='openpyxl')

    # --- Normalize columns ---
    df.columns = [
        str(col).strip().lower().replace(" ", "_").replace("-", "_")
        for col in df.columns
    ]

    # --- Clean nulls ---
    df = df.replace({pd.NA: None, "": None, "N/A": None, "null": None})

    # --- Convert to JSON ---
    result = {
        "file": os.path.basename(file_path),
        "sheet": sheet_name,
        "total_rows": len(df),
        "columns_found": list(df.columns),
        "data": df.to_dict(orient="records")
    }

    return json.dumps(result, indent=2, ensure_ascii=False)


@tool
def calculate_hr_kpis(read_excel_output: str) -> str:
    """
    Calculate HR KPIs from the JSON output of read_hr_excel().

    Args:
        read_excel_output (str): JSON string returned by read_hr_excel()

    Returns:
        str: JSON with KPI results
    """
    # ------------------------------------------------------------------
    # 1. Parse input
    # ------------------------------------------------------------------
    try:
        payload: Dict[str, Any] = json.loads(read_excel_output)
    except json.JSONDecodeError as e:
        raise ValueError(f"Invalid JSON from read_hr_excel: {e}")

    if "data" not in payload:
        raise ValueError("Missing 'data' field in read_hr_excel output")

    df = pd.DataFrame(payload["data"])

    # ------------------------------------------------------------------
    # 2. Helper: safe date conversion
    # ------------------------------------------------------------------
    def to_date(s):
        if pd.isna(s) or s is None:
            return None
        try:
            return pd.to_datetime(s, errors="coerce")
        except Exception:
            return None

    df["hire_date_dt"] = df["hire_date"].apply(to_date)
    df["term_date_dt"] = df.get("termination_date", pd.Series([None]*len(df))).apply(to_date)

    today = datetime.today()

    # ------------------------------------------------------------------
    # 3. KPI Calculations
    # ------------------------------------------------------------------
    total_employees = len(df)

    # 1. Turnover Rate (employees with termination date)
    terminated = df["term_date_dt"].notna().sum()
    turnover_rate = round((terminated / total_employees) * 100, 2) if total_employees else 0

    # 2. Average Tenure (years) – active employees only
    active = df[df["term_date_dt"].isna()]
    if not active.empty:
        tenure_days = (today - active["hire_date_dt"]).dt.days
        avg_tenure_years = round(tenure_days.mean() / 365.25, 2)
    else:
        avg_tenure_years = 0.0

    # 3. Average Absences (days)
    avg_absences = round(df["absences"].astype(float).mean(), 2) if "absences" in df else 0.0

    # 4. Average Satisfaction Score
    avg_satisfaction = round(df["satisfaction_score"].astype(float).mean(), 2) if "satisfaction_score" in df else 0.0

    # 5. Headcount by Department
    dept_counts = df["department"].value_counts().to_dict()
    dept_headcount = {k: int(v) for k, v in dept_counts.items()}

    # 6. Average Salary
    avg_salary = round(df["salary"].astype(float).mean(), 0) if "salary" in df else 0

    # 7. Remote vs On-site Ratio
    remote = df["location"].str.lower().str.contains("remote", na=False).sum()
    remote_ratio = round((remote / total_employees) * 100, 2) if total_employees else 0

    # 8. New Hires Last 12 Months
    last_year = today - pd.DateOffset(years=1)
    new_hires = df[df["hire_date_dt"] >= last_year].shape[0]
    new_hire_rate = round((new_hires / total_employees) * 100, 2) if total_employees else 0

    # ------------------------------------------------------------------
    # 4. Build result
    # ------------------------------------------------------------------
    kpis = {
        "total_employees": int(total_employees),
        "turnover_rate_percent": turnover_rate,
        "average_tenure_years": avg_tenure_years,
        "average_absences_days": avg_absences,
        "average_satisfaction_score": avg_satisfaction,
        "average_salary": int(avg_salary),
        "remote_ratio_percent": remote_ratio,
        "new_hires_last_12_months": int(new_hires),
        "new_hire_rate_percent": new_hire_rate,
        "headcount_by_department": dept_headcount
    }

    logger.info(f"KPIs calculated: {kpis}")
    return json.dumps(kpis, indent=2, ensure_ascii=False)



#result = read_hr_excel.invoke(str(file_path))

# Parse to dict
#data = json.loads(result)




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


@tool
def generate_pdf_report(kpis_json: str, title: str = "HR KPI Report") -> str:
    """
    Generate a clean PDF report from KPI JSON.
    NO DEPARTMENTS. Only flat KPIs.
    """
    data = json.loads(kpis_json)

    # In-memory PDF buffer
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=1*inch, leftMargin=1*inch)
    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Title'],
        fontSize=18,
        spaceAfter=30,
        textColor=colors.HexColor("#1a5276")
    )
    bullet_style = ParagraphStyle(
        'Bullet',
        parent=styles['Normal'],
        fontSize=11,
        leading=15,
        leftIndent=20,
        bulletIndent=10
    )

    # Build content
    story = []

    # Title + Date
    story.append(Paragraph(title, title_style))
    story.append(Paragraph(f"<i>Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}</i>", bullet_style))
    story.append(Spacer(1, 0.3*inch))

    # KPIs as bullets (skip any dicts or lists)
    for key, value in data.items():
        if isinstance(value, (dict, list)):
            continue  # Skip headcount_by_department, etc.

        label = key.replace("_", " ").title()
        text = f"<bullet>•</bullet> <b>{label}:</b> <font color='#2c3e50'>{value}</font>"
        story.append(Paragraph(text, bullet_style))
        story.append(Spacer(1, 0.1*inch))

    # Build PDF
    doc.build(story)
    buffer.seek(0)

    # Return base64
    pdf_b64 = base64.b64encode(buffer.read()).decode("utf-8")
    return f"data:application/pdf;base64,{pdf_b64}"

#kpi_json = calculate_hr_kpis.invoke(result)
#print(kpi_json)

import json
import base64
from pathlib import Path

if __name__ == "__main__":
    # ---- Step 1: Read Excel file ----
    print(f"Reading file: {file_path}")
    result = read_hr_excel.invoke(file_path)  # JSON string

    # ---- Step 2: Calculate KPIs ----
    print("\nCalculating KPIs...")
    kpi_json = calculate_hr_kpis.invoke(result)
    
    # Print KPI JSON (pretty)
    print("\nKPI JSON:")
    print(json.dumps(json.loads(kpi_json), indent=2))

    # ---- Step 3: Generate PDF ----
    print("\nGenerating PDF report...")
    pdf_data_uri = generate_pdf_report.invoke({
        "kpis_json": kpi_json,
        "title": "HR KPI Report – October 2025"
    })

    # Print base64 (first 100 chars + ...)
    print("\nPDF (base64):")
    print(pdf_data_uri[:100] + "...")

    # ---- Step 4: Save PDF to disk ----
    if not pdf_data_uri.startswith("data:application/pdf;base64,"):
        raise ValueError("Invalid PDF data URI")

    b64_string = pdf_data_uri.split(",", 1)[1]
    pdf_bytes = base64.b64decode(b64_string)

    out_path = Path("outputs/hr_report_from_kpis.pdf")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(pdf_bytes)

    print(f"\nPDF saved: {out_path.resolve()}")
    print(f"   Size: {len(pdf_bytes) // 1024} KB")