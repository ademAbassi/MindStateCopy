"""add insight_agent_conversations table

Revision ID: e8d0716a57b8
Revises: 88d86f3868b2
Create Date: 2026-01-20 11:44:03.002023

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'e8d0716a57b8'
down_revision:  Union[str, Sequence[str], None] = '88d86f3868b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_index(table_name: str, index_name:  str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)


def upgrade() -> None:
    """Upgrade schema."""
    # Create insight_conversations table if it doesn't exist
    if not _has_table("insight_conversations"):
        op.create_table('insight_conversations',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('msgs', sa.JSON(), nullable=False),
            sa.Column('latest_report_html', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create index if table exists and index doesn't exist
    idx_user_id = op.f('ix_insight_conversations_user_id')
    if _has_table("insight_conversations") and not _has_index("insight_conversations", idx_user_id):
        op.create_index(idx_user_id, 'insight_conversations', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_user_id = op.f('ix_insight_conversations_user_id')
    if _has_table("insight_conversations") and _has_index("insight_conversations", idx_user_id):
        op.drop_index(idx_user_id, table_name='insight_conversations')

    # Drop table if it exists
    if _has_table("insight_conversations"):
        op.drop_table('insight_conversations')