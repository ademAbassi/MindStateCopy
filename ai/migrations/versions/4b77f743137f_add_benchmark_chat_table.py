"""add_benchmark_chat_table

Revision ID: 4b77f743137f
Revises: 89ad2559274c
Create Date: 2026-01-06 10:34:24.541512

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '4b77f743137f'
down_revision: Union[str, Sequence[str], None] = '89ad2559274c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name:  str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def _has_index(table_name: str, index_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)


def upgrade() -> None:
    """Upgrade schema."""
    # Create market_chats table if it doesn't exist
    if not _has_table("market_chats"):
        op.create_table('market_chats',
            sa.Column('id', sa. Integer(), nullable=False),
            sa.Column('session_id', sa.String(), nullable=False),
            sa.Column('msgs', sa.JSON(), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )
    # Create index if table exists and index doesn't exist
    idx_session = op.f('ix_market_chats_session_id')
    if _has_table("market_chats") and not _has_index("market_chats", idx_session):
        op.create_index(idx_session, 'market_chats', ['session_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_session = op.f('ix_market_chats_session_id')
    if _has_table("market_chats") and _has_index("market_chats", idx_session):
        op.drop_index(idx_session, table_name='market_chats')
    # Drop table if it exists
    if _has_table("market_chats"):
        op.drop_table('market_chats')