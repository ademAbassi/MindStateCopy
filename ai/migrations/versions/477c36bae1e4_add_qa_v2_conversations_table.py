"""add qa_v2_conversations table

Revision ID: 477c36bae1e4
Revises:  b5faed632a09
Create Date: 2026-01-16 14:20:59.251999

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '477c36bae1e4'
down_revision: Union[str, Sequence[str], None] = 'b5faed632a09'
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
    # Create qa_conversations_v2 table if it doesn't exist
    if not _has_table("qa_conversations_v2"):
        op.create_table('qa_conversations_v2',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('target_url', sa.String(), nullable=True),
            sa.Column('test_cases', sa.Text(), nullable=True),
            sa.Column('test_results', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create index if table exists and index doesn't exist
    idx_user_id = op.f('ix_qa_conversations_v2_user_id')
    if _has_table("qa_conversations_v2") and not _has_index("qa_conversations_v2", idx_user_id):
        op.create_index(idx_user_id, 'qa_conversations_v2', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_user_id = op.f('ix_qa_conversations_v2_user_id')
    if _has_table("qa_conversations_v2") and _has_index("qa_conversations_v2", idx_user_id):
        op.drop_index(idx_user_id, table_name='qa_conversations_v2')

    # Drop table if it exists
    if _has_table("qa_conversations_v2"):
        op.drop_table('qa_conversations_v2')
