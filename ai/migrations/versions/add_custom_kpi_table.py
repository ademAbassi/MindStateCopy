"""add custom kpi results table

Revision ID: add_custom_kpi_table
Revises: d43cd0303e38
Create Date: 2026-01-21 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'add_custom_kpi_table'
down_revision: Union[str, None] = '6189030ecf8a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create custom_kpi_results table for storing dynamic KPI calculations."""
    op.create_table(
        'custom_kpi_results',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('file_id', sa.Integer(), nullable=False),
        sa.Column('kpi_description', sa.Text(), nullable=False),
        sa.Column('result_json', sa.JSON(), nullable=True),
        sa.Column('sql_query', sa.Text(), nullable=True),
        sa.Column('calculated_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['file_id'], ['financial_files.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(
        op.f('ix_custom_kpi_results_file_id'),
        'custom_kpi_results',
        ['file_id'],
        unique=False
    )
    op.create_index(
        op.f('ix_custom_kpi_results_calculated_at'),
        'custom_kpi_results',
        ['calculated_at'],
        unique=False
    )


def downgrade() -> None:
    """Drop custom_kpi_results table."""
    op.drop_index(op.f('ix_custom_kpi_results_calculated_at'), table_name='custom_kpi_results')
    op.drop_index(op.f('ix_custom_kpi_results_file_id'), table_name='custom_kpi_results')
    op.drop_table('custom_kpi_results')
