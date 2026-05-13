"""add translation_history table

Revision ID: 9d0e1f2a3b4c
Revises: 8c9d0e1f2a3b
Create Date: 2026-05-13
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = '9d0e1f2a3b4c'
down_revision: Union[str, Sequence[str], None] = '8c9d0e1f2a3b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    if _has_table('translation_history'):
        return
    op.create_table(
        'translation_history',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('user_id', sa.String(), nullable=False),
        sa.Column('workspace_id', sa.String(), nullable=True),
        sa.Column('client_id', sa.String(), nullable=True),
        sa.Column('source_lang', sa.String(), nullable=True),
        sa.Column('target_lang', sa.String(), nullable=False),
        sa.Column('source_chars', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('target_chars', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('chunk_count', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('glossary_applied', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('file_name', sa.String(), nullable=True),
        sa.Column('file_kind', sa.String(), nullable=True),
        sa.Column('source_preview', sa.Text(), nullable=True),
        sa.Column('target_preview', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_translation_history_user_id', 'translation_history', ['user_id'])
    op.create_index('ix_translation_history_workspace_id', 'translation_history', ['workspace_id'])
    op.create_index('ix_translation_history_target_lang', 'translation_history', ['target_lang'])
    op.create_index('ix_translation_history_created_at', 'translation_history', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_translation_history_created_at', table_name='translation_history')
    op.drop_index('ix_translation_history_target_lang', table_name='translation_history')
    op.drop_index('ix_translation_history_workspace_id', table_name='translation_history')
    op.drop_index('ix_translation_history_user_id', table_name='translation_history')
    op.drop_table('translation_history')
