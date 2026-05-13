"""add translation_glossary table

Revision ID: 8c9d0e1f2a3b
Revises: 7b8c9d0e1f2a
Create Date: 2026-05-13
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = '8c9d0e1f2a3b'
down_revision: Union[str, Sequence[str], None] = '7b8c9d0e1f2a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    if _has_table('translation_glossary'):
        return
    op.create_table(
        'translation_glossary',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('workspace_id', sa.String(), nullable=True),
        sa.Column('user_id', sa.String(), nullable=False),
        sa.Column('client_id', sa.String(), nullable=True),
        sa.Column('source_term', sa.String(), nullable=False),
        sa.Column('target_term', sa.String(), nullable=False),
        sa.Column('target_lang', sa.String(), nullable=False, server_default='*'),
        sa.Column('case_sensitive', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['workspace_id'], ['workspaces.id'], ondelete='CASCADE'),
    )
    op.create_index('ix_translation_glossary_workspace_id', 'translation_glossary', ['workspace_id'])
    op.create_index('ix_translation_glossary_user_id', 'translation_glossary', ['user_id'])
    op.create_index('ix_translation_glossary_target_lang', 'translation_glossary', ['target_lang'])
    op.create_index('ix_translation_glossary_source_term', 'translation_glossary', ['source_term'])


def downgrade() -> None:
    op.drop_index('ix_translation_glossary_source_term', table_name='translation_glossary')
    op.drop_index('ix_translation_glossary_target_lang', table_name='translation_glossary')
    op.drop_index('ix_translation_glossary_user_id', table_name='translation_glossary')
    op.drop_index('ix_translation_glossary_workspace_id', table_name='translation_glossary')
    op.drop_table('translation_glossary')
