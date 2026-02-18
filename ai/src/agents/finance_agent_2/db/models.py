# ai/src/agents/finance_agent2/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime, Float, JSON
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class FinanceConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for finance agent.
    Stores conversation metadata and file references.
    """
    __tablename__ = "finance_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # First 50 chars of first message
    
    # File handling - MinIO paths (persistent storage)
    uploaded_file_path = Column(String, nullable=True)   # finance_files/{conv_id}/original.xlsx
    uploaded_filename = Column(String, nullable=True)    # Original filename for Content-Disposition
    processed_data_path = Column(String, nullable=True)  # finance_files/{conv_id}/processed.json


class FinanceChatHistory(Base):
    """
    Model for finance_agent conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "finance_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to FinanceConversation.id
    message = Column(Text)  # JSON string containing LangChain message format


class FinanceFile(Base, TimestampMixin):
    """
    Model for uploaded financial files metadata.
    """
    __tablename__ = "finance_files"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(String, index=True)  # Links to FinanceConversation.id
    filename = Column(String, nullable=False)
    file_type = Column(String)  # xlsx, csv, etc.
    sheet_name = Column(String, default="Sheet1")
    total_rows = Column(Integer, default=0)
    columns = Column(JSON)  # List of column names
    minio_path = Column(String)  # Path in MinIO storage


class FinanceRecord(Base):
    """
    Individual financial transaction records extracted from files.
    """
    __tablename__ = "finance_records"

    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, index=True)  # Links to FinanceFile.id
    transaction_date = Column(DateTime)
    description = Column(Text)
    amount = Column(Float)
    currency = Column(String, default="USD")
    category = Column(String)
    account = Column(String)


class FinanceKPIReport(Base, TimestampMixin):
    """
    Stored KPI calculations and reports.
    """
    __tablename__ = "finance_kpi_reports"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(String, index=True)
    file_id = Column(Integer, index=True)
    kpis_json = Column(JSON)  # Full KPI data
    report_type = Column(String)  # summary, monthly, quarterly, etc.


class FinanceChart(Base, TimestampMixin):
    """
    Stored charts generated during conversations.
    """
    __tablename__ = "finance_charts"

    id = Column(String, primary_key=True)  # chart_id
    conversation_id = Column(String, index=True, nullable=False)  # Links to FinanceConversation.id
    user_id = Column(String, index=True, nullable=False)
    chart_type = Column(String, nullable=False)  # bar, line, pie, scatter, etc.
    title = Column(String)
    
    # Storage paths in MinIO
    html_minio_path = Column(String)  # Interactive HTML chart
    png_minio_path = Column(String, nullable=True)  # PNG snapshot
    json_minio_path = Column(String)  # Plotly JSON specification
    
    # Full Plotly JSON stored directly for fast retrieval on history load
    plotly_json = Column(Text, nullable=True)
    
    # Chart metadata
    x_column = Column(String, nullable=True)
    y_column = Column(String, nullable=True)
    chart_metadata = Column(JSON, nullable=True)  # Additional parameters (renamed from 'metadata' to avoid SQLAlchemy conflict)
