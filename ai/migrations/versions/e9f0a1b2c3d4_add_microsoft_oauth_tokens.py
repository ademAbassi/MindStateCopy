"""Add Microsoft OAuth token columns to user_profiles

Revision ID: e9f0a1b2c3d4
Revises: b7c8d9e0f1a2
Create Date: 2026-03-22 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = 'e9f0a1b2c3d4'
down_revision: Union[str, Sequence[str], None] = 'b7c8d9e0f1a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = [
    ('microsoft_access_token', sa.Text()),
    ('microsoft_refresh_token', sa.Text()),
    ('microsoft_token_expiry', sa.DateTime()),
    ('microsoft_email', sa.String()),
]


def upgrade() -> None:
    bind = op.get_bind()
    columns = [c['name'] for c in inspect(bind).get_columns('user_profiles')]
    for col_name, col_type in _COLUMNS:
        if col_name not in columns:
            op.add_column('user_profiles', sa.Column(col_name, col_type, nullable=True))


def downgrade() -> None:
    for col_name, _ in _COLUMNS:
        op.drop_column('user_profiles', col_name)
