"""add insight_agent chat table

Revision ID: ef274ac8884c
Revises: e8d0716a57b8
Create Date: 2026-01-20 17:26:59.019028

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'ef274ac8884c'
down_revision: Union[str, Sequence[str], None] = 'e8d0716a57b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector. has_table(table_name):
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
    # Create insight_chat table if it doesn't exist
    if not _has_table("insight_chat"):
        op.create_table('insight_chat',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('session_id', sa.Text(), nullable=True),
            sa.Column('message', sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create indexes if table exists and indexes don't exist
    idx_id = op.f('ix_insight_chat_id')
    if _has_table("insight_chat") and not _has_index("insight_chat", idx_id):
        op.create_index(idx_id, 'insight_chat', ['id'], unique=False)

    idx_session = op.f('ix_insight_chat_session_id')
    if _has_table("insight_chat") and not _has_index("insight_chat", idx_session):
        op.create_index(idx_session, 'insight_chat', ['session_id'], unique=False)

    # Drop market_chats table and its index if they exist
    idx_market = op.f('ix_market_chats_session_id')
    if _has_table("market_chats") and _has_index("market_chats", idx_market):
        op.drop_index(idx_market, table_name='market_chats')

    if _has_table("market_chats"):
        op.drop_table('market_chats')

    # Drop msgs column from insight_conversations if it exists
    if _has_table("insight_conversations") and _has_column("insight_conversations", "msgs"):
        op.drop_column('insight_conversations', 'msgs')


def downgrade() -> None:
    """Downgrade schema."""
    # Re-add msgs column to insight_conversations if it doesn't exist
    if _has_table("insight_conversations") and not _has_column("insight_conversations", "msgs"):
        op.add_column('insight_conversations', sa.Column('msgs', postgresql. JSON(astext_type=sa.Text()), autoincrement=False, nullable=False))

    # Recreate market_chats table if it doesn't exist
    if not _has_table("market_chats"):
        op.create_table('market_chats',
            sa.Column('id', sa.INTEGER(), autoincrement=True, nullable=False),
            sa.Column('session_id', sa.VARCHAR(), autoincrement=False, nullable=False),
            sa.Column('msgs', postgresql.JSON(astext_type=sa.Text()), autoincrement=False, nullable=False),
            sa.Column('created_at', postgresql. TIMESTAMP(timezone=True), autoincrement=False, nullable=True),
            sa.Column('updated_at', postgresql.TIMESTAMP(timezone=True), autoincrement=False, nullable=True),
            sa.PrimaryKeyConstraint('id', name='market_chats_pkey')
        )

    # Recreate market_chats index if table exists and index doesn't exist
    idx_market = op.f('ix_market_chats_session_id')
    if _has_table("market_chats") and not _has_index("market_chats", idx_market):
        op.create_index(idx_market, 'market_chats', ['session_id'], unique=False)

    # Drop insight_chat indexes if they exist
    idx_session = op.f('ix_insight_chat_session_id')
    if _has_table("insight_chat") and _has_index("insight_chat", idx_session):
        op.drop_index(idx_session, table_name='insight_chat')

    idx_id = op.f('ix_insight_chat_id')
    if _has_table("insight_chat") and _has_index("insight_chat", idx_id):
        op.drop_index(idx_id, table_name='insight_chat')

    # Drop insight_chat table if it exists
    if _has_table("insight_chat"):
        op.drop_table('insight_chat')