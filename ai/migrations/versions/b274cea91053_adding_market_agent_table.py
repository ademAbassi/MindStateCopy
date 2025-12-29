"""adding market_agent table

Revision ID: b274cea91053
Revises: cd9e3511cfd4
Create Date: 2025-12-29 15:02:24.861113

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'b274cea91053'
down_revision: Union[str, Sequence[str], None] = 'cd9e3511cfd4'
branch_labels:  Union[str, Sequence[str], None] = None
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


def _has_index(table_name:  str, index_name: str) -> bool:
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
    # Drop index if it exists
    idx_session = op.f('ix_market_chats_session_id')
    if _has_table("market_chats") and _has_index("market_chats", idx_session):
        op.drop_index(idx_session, table_name='market_chats')
    # Drop table if it exists
    if _has_table("market_chats"):
        op.drop_table('market_chats')