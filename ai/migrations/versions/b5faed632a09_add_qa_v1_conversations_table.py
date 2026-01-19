"""add qa_v1_conversations table

Revision ID: b5faed632a09
Revises: 4f838ebb13a4
Create Date: 2026-01-15 22:42:28.504104

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'b5faed632a09'
down_revision: Union[str, Sequence[str], None] = '4f838ebb13a4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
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
    # Create qa_conversations table if it doesn't exist
    if not _has_table("qa_conversations"):
        op.create_table('qa_conversations',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('target_url', sa.String(), nullable=True),
            sa.Column('test_cases', sa.Text(), nullable=True),
            sa.Column('selenium_code', sa.Text(), nullable=True),
            sa.Column('test_results', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create index if table exists and index doesn't exist
    idx_user_id = op.f('ix_qa_conversations_user_id')
    if _has_table("qa_conversations") and not _has_index("qa_conversations", idx_user_id):
        op.create_index(idx_user_id, 'qa_conversations', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_user_id = op.f('ix_qa_conversations_user_id')
    if _has_table("qa_conversations") and _has_index("qa_conversations", idx_user_id):
        op.drop_index(idx_user_id, table_name='qa_conversations')

    # Drop table if it exists
    if _has_table("qa_conversations"):
        op.drop_table('qa_conversations')