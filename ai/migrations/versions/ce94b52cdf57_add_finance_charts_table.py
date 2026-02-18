"""add finance charts table

Revision ID: ce94b52cdf57
Revises: aab202f8f7aa
Create Date: 2026-02-16 11:21:05.464269

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ce94b52cdf57'
down_revision: Union[str, Sequence[str], None] = 'e52951822d32'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'finance_charts',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('conversation_id', sa.String(), nullable=False),
        sa.Column('user_id', sa.String(), nullable=False),
        sa.Column('chart_type', sa.String(), nullable=False),
        sa.Column('title', sa.String(), nullable=True),
        sa.Column('html_minio_path', sa.String(), nullable=True),
        sa.Column('png_minio_path', sa.String(), nullable=True),
        sa.Column('json_minio_path', sa.String(), nullable=True),
        sa.Column('x_column', sa.String(), nullable=True),
        sa.Column('y_column', sa.String(), nullable=True),
        sa.Column('chart_metadata', sa.JSON(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_finance_charts_conversation_id'), 'finance_charts', ['conversation_id'], unique=False)
    op.create_index(op.f('ix_finance_charts_user_id'), 'finance_charts', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_finance_charts_user_id'), table_name='finance_charts')
    op.drop_index(op.f('ix_finance_charts_conversation_id'), table_name='finance_charts')
    op.drop_table('finance_charts')
