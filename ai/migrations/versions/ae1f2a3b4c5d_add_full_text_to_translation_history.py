"""add source_text and target_text to translation_history

Revision ID: ae1f2a3b4c5d
Revises: 9d0e1f2a3b4c
Create Date: 2026-05-13
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = 'ae1f2a3b4c5d'
down_revision: Union[str, Sequence[str], None] = '9d0e1f2a3b4c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return any(c["name"] == column for c in inspector.get_columns(table))


def upgrade() -> None:
    if not _has_column('translation_history', 'source_text'):
        op.add_column('translation_history', sa.Column('source_text', sa.Text(), nullable=True))
    if not _has_column('translation_history', 'target_text'):
        op.add_column('translation_history', sa.Column('target_text', sa.Text(), nullable=True))


def downgrade() -> None:
    if _has_column('translation_history', 'target_text'):
        op.drop_column('translation_history', 'target_text')
    if _has_column('translation_history', 'source_text'):
        op.drop_column('translation_history', 'source_text')
