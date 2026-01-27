"""generic_agents chat_summarization

Revision ID: 6a5c12266ec6
Revises: d43cd0303e38
Create Date: 2026-01-26 16:24:34.041992

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '6a5c12266ec6'
down_revision: Union[str, Sequence[str], None] = 'd43cd0303e38'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def upgrade() -> None:
    """Upgrade schema."""
    # Add new columns if table exists and columns don't exist
    if _has_table("conversations") and not _has_column("conversations", "summary"):
        op.add_column('conversations', sa.Column('summary', sa.Text(), nullable=True))

    if _has_table("conversations") and not _has_column("conversations", "summary_metadata"):
        op.add_column('conversations', sa.Column('summary_metadata', postgresql.JSONB(astext_type=sa.Text()), nullable=True))

    if _has_table("conversations") and not _has_column("conversations", "last_summarized_at"):
        op.add_column('conversations', sa.Column('last_summarized_at', sa.DateTime(), nullable=True))

    if _has_table("conversations") and not _has_column("conversations", "summarized_message_count"):
        op.add_column('conversations', sa.Column('summarized_message_count', sa.Integer(), nullable=True))

    # Drop messages column if table exists and column exists
    if _has_table("conversations") and _has_column("conversations", "messages"):
        op.drop_column('conversations', 'messages')


def downgrade() -> None:
    """Downgrade schema."""
    # Re-add messages column if table exists and column doesn't exist
    if _has_table("conversations") and not _has_column("conversations", "messages"):
        op.add_column('conversations', sa.Column('messages', postgresql.ARRAY(postgresql.JSONB(astext_type=sa.Text())), autoincrement=False, nullable=False))

    # Drop new columns if table exists and columns exist
    if _has_table("conversations") and _has_column("conversations", "summarized_message_count"):
        op.drop_column('conversations', 'summarized_message_count')

    if _has_table("conversations") and _has_column("conversations", "last_summarized_at"):
        op.drop_column('conversations', 'last_summarized_at')

    if _has_table("conversations") and _has_column("conversations", "summary_metadata"):
        op.drop_column('conversations', 'summary_metadata')

    if _has_table("conversations") and _has_column("conversations", "summary"):
        op.drop_column('conversations', 'summary')