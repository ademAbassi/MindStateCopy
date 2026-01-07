"""add_legal_agent_conversations_table

Revision ID: 7cd7e174db13
Revises: 4b77f743137f
Create Date: 2026-01-06 16:07:06.490965

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '7cd7e174db13'
down_revision: Union[str, Sequence[str], None] = '4b77f743137f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name:  str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_index(table_name: str, index_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)


def upgrade() -> None:
    """Upgrade schema."""
    # Create legal_conversations table if it doesn't exist
    if not _has_table("legal_conversations"):
        op.create_table('legal_conversations',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('stage', sa.String(), nullable=True),
            sa.Column('document_type', sa. String(), nullable=True),
            sa.Column('document_details', sa.Text(), nullable=True),
            sa.Column('legal_context', sa.Text(), nullable=True),
            sa.Column('draft', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa. DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create index if table exists and index doesn't exist
    idx_user_id = op.f('ix_legal_conversations_user_id')
    if _has_table("legal_conversations") and not _has_index("legal_conversations", idx_user_id):
        op.create_index(idx_user_id, 'legal_conversations', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_user_id = op.f('ix_legal_conversations_user_id')
    if _has_table("legal_conversations") and _has_index("legal_conversations", idx_user_id):
        op.drop_index(idx_user_id, table_name='legal_conversations')

    # Drop table if it exists
    if _has_table("legal_conversations"):
        op.drop_table('legal_conversations')