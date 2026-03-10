"""Add tender chat models

Revision ID: 3b15b67ad393
Revises: 9ba0404344bc
Create Date: 2026-03-06 15:50:00.571792

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '3b15b67ad393'
down_revision: Union[str, Sequence[str], None] = '9ba0404344bc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_index(table_name: str, index_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    indexes = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in indexes)


def upgrade() -> None:
    """Upgrade schema."""

    # --- Table 1: tender_chat ---
    if not _has_table("tender_chat"):
        op.create_table('tender_chat',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('session_id', sa.Text(), nullable=True),
            sa.Column('message', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), server_default=sa.text('now()'), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    ix_chat_id = op.f('ix_tender_chat_id')
    if _has_table("tender_chat") and not _has_index("tender_chat", ix_chat_id):
        op.create_index(ix_chat_id, 'tender_chat', ['id'], unique=False)

    ix_chat_session = op.f('ix_tender_chat_session_id')
    if _has_table("tender_chat") and not _has_index("tender_chat", ix_chat_session):
        op.create_index(ix_chat_session, 'tender_chat', ['session_id'], unique=False)

    # --- Table 2: tender_conversations ---
    if not _has_table("tender_conversations"):
        op.create_table('tender_conversations',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    ix_conv_user = op.f('ix_tender_conversations_user_id')
    if _has_table("tender_conversations") and not _has_index("tender_conversations", ix_conv_user):
        op.create_index(ix_conv_user, 'tender_conversations', ['user_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""

    # --- Drop tender_conversations ---
    ix_conv_user = op.f('ix_tender_conversations_user_id')
    if _has_table("tender_conversations") and _has_index("tender_conversations", ix_conv_user):
        op.drop_index(ix_conv_user, table_name='tender_conversations')

    if _has_table("tender_conversations"):
        op.drop_table('tender_conversations')

    # --- Drop tender_chat ---
    ix_chat_session = op.f('ix_tender_chat_session_id')
    if _has_table("tender_chat") and _has_index("tender_chat", ix_chat_session):
        op.drop_index(ix_chat_session, table_name='tender_chat')

    ix_chat_id = op.f('ix_tender_chat_id')
    if _has_table("tender_chat") and _has_index("tender_chat", ix_chat_id):
        op.drop_index(ix_chat_id, table_name='tender_chat')

    if _has_table("tender_chat"):
        op.drop_table('tender_chat')