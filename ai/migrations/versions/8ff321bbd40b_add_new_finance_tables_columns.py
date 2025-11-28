"""add new finance tables / columns

Revision ID: 8ff321bbd40b
Revises: ab197eff42c8
Create Date: 2025-11-18 16:25:15.468553

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

# revision identifiers
revision: str = '8ff321bbd40b'
down_revision: Union[str, Sequence[str], None] = 'ab197eff42c8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = Inspector.from_engine(bind)

    existing_tables = inspector.get_table_names()

    # financial_files
    if "financial_files" not in existing_tables:
        op.create_table(
            'financial_files',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('filename', sa.String(), nullable=False),
            sa.Column('sheet_name', sa.String(), nullable=True),
            sa.Column('total_rows', sa.Integer(), nullable=True),
            sa.Column('columns', sa.JSON(), nullable=True),
            sa.Column('uploaded_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # financial_kpi_reports
    if "financial_kpi_reports" not in existing_tables:
        op.create_table(
            'financial_kpi_reports',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('file_id', sa.Integer(), nullable=True),
            sa.Column('kpis_json', sa.JSON(), nullable=True),
            sa.Column('calculation_date', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['file_id'], ['financial_files.id']),
            sa.PrimaryKeyConstraint('id')
        )

    # financial_records
    if "financial_records" not in existing_tables:
        op.create_table(
            'financial_records',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('transaction_date', sa.DateTime(), nullable=True),
            sa.Column('description', sa.String(), nullable=True),
            sa.Column('amount', sa.Float(), nullable=True),
            sa.Column('currency', sa.String(), nullable=True),
            sa.Column('category', sa.String(), nullable=True),
            sa.Column('account', sa.String(), nullable=True),
            sa.Column('file_id', sa.Integer(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['file_id'], ['financial_files.id']),
            sa.PrimaryKeyConstraint('id')
        )

    # pdf_reports
    if "pdf_reports" not in existing_tables:
        op.create_table(
            'pdf_reports',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('kpi_report_id', sa.Integer(), nullable=True),
            sa.Column('path', sa.String(), nullable=True),
            sa.Column('generated_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['kpi_report_id'], ['financial_kpi_reports.id']),
            sa.PrimaryKeyConstraint('id')
        )


def downgrade() -> None:
    pass

