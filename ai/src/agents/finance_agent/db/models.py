# ai/src/agents/finance_agent/db/models.py
from sqlalchemy import Column, Integer, String, Float, DateTime, JSON, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from  ai.src.data.base import Base


class FinanceChatHistory(Base):
    __tablename__ = "finance_agent"
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # For easy filtering by session
    message = Column(Text)  # JSON string containing LangChain message format

class FinancialFile(Base):
    __tablename__ = "financial_files"
    id = Column(Integer, primary_key=True)
    filename = Column(String, nullable=False)
    sheet_name = Column(String, default="Sheet1")
    total_rows = Column(Integer)
    columns = Column(JSON)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    records = relationship("FinancialRecord", back_populates="file")
    kpi_reports = relationship("FinancialKPIReport", back_populates="file")

class FinancialRecord(Base):
    __tablename__ = "financial_records"
    id = Column(Integer, primary_key=True)
    transaction_date = Column(DateTime)
    description = Column(String)
    amount = Column(Float)
    currency = Column(String)
    category = Column(String)
    account = Column(String)
    file_id = Column(Integer, ForeignKey("financial_files.id"))
    file = relationship("FinancialFile", back_populates="records")
    created_at = Column(DateTime, default=datetime.utcnow)

class FinancialKPIReport(Base):
    __tablename__ = "financial_kpi_reports"
    id = Column(Integer, primary_key=True)
    file_id = Column(Integer, ForeignKey("financial_files.id"))
    kpis_json = Column(JSON)
    calculation_date = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    file = relationship("FinancialFile", back_populates="kpi_reports")

class PDFReport(Base):
    __tablename__ = "pdf_reports"
    id = Column(Integer, primary_key=True)
    kpi_report_id = Column(Integer, ForeignKey("financial_kpi_reports.id"))
    path = Column(String)
    generated_at = Column(DateTime, default=datetime.utcnow)


class CustomKPIResult(Base):
    """Store custom/dynamic KPI calculation results."""
    __tablename__ = "custom_kpi_results"
    id = Column(Integer, primary_key=True)
    file_id = Column(Integer, ForeignKey("financial_files.id"))
    kpi_description = Column(Text, nullable=False)  # Natural language description
    result_json = Column(JSON)  # Calculation result
    sql_query = Column(Text)  # SQL query used for transparency
    calculated_at = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)
    file = relationship("FinancialFile")
