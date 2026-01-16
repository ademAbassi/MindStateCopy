"""add_qa_agent_v2_history_table

Revision ID:  4f838ebb13a4
Revises: 7cd7e174db13
Create Date: 2026-01-15 09:33:14.604078

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '4f838ebb13a4'
down_revision: Union[str, Sequence[str], None] = '7cd7e174db13'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_index(table_name:  str, index_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)


def upgrade() -> None:
    """Upgrade schema."""
    # Create qa_chat_v2 table if it doesn't exist
    if not _has_table("qa_chat_v2"):
        op.create_table('qa_chat_v2',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('session_id', sa.Text(), nullable=True),
            sa.Column('message', sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Create indexes if table exists and indexes don't exist
    idx_id = op.f('ix_qa_chat_v2_id')
    if _has_table("qa_chat_v2") and not _has_index("qa_chat_v2", idx_id):
        op.create_index(idx_id, 'qa_chat_v2', ['id'], unique=False)

    idx_session = op.f('ix_qa_chat_v2_session_id')
    if _has_table("qa_chat_v2") and not _has_index("qa_chat_v2", idx_session):
        op.create_index(idx_session, 'qa_chat_v2', ['session_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Drop indexes if they exist
    idx_session = op.f('ix_qa_chat_v2_session_id')
    if _has_table("qa_chat_v2") and _has_index("qa_chat_v2", idx_session):
        op.drop_index(idx_session, table_name='qa_chat_v2')

    idx_id = op.f('ix_qa_chat_v2_id')
    if _has_table("qa_chat_v2") and _has_index("qa_chat_v2", idx_id):
        op.drop_index(idx_id, table_name='qa_chat_v2')

    # Drop table if it exists
    if _has_table("qa_chat_v2"):
        op.drop_table('qa_chat_v2')