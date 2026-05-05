"""add branding columns to clients table

Revision ID: b1a2c3d4e5f6
Revises: 923be5044e4d
Create Date: 2026-05-05
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b1a2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = '923be5044e4d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('clients', sa.Column('display_name', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('logo_filename', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('icon_filename', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('primary_color', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('accent_color', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('gradient_from', sa.String(), nullable=True))
    op.add_column('clients', sa.Column('gradient_to', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('clients', 'gradient_to')
    op.drop_column('clients', 'gradient_from')
    op.drop_column('clients', 'accent_color')
    op.drop_column('clients', 'primary_color')
    op.drop_column('clients', 'icon_filename')
    op.drop_column('clients', 'logo_filename')
    op.drop_column('clients', 'display_name')
