"""Add connector columns to user_profiles

Revision ID: b7c8d9e0f1a2
Revises: b2c3d4e5f6g7
Create Date: 2026-03-22 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'b7c8d9e0f1a2'
down_revision: Union[str, Sequence[str], None] = 'b2c3d4e5f6g7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_CONNECTOR_COLUMNS = [
    'connector_outlook',
    'connector_teams',
    'connector_sharepoint',
    'connector_slack',
    'connector_github',
    'connector_google_drive',
    'connector_gmail',
]


def upgrade() -> None:
    bind = op.get_bind()
    columns = [c['name'] for c in inspect(bind).get_columns('user_profiles')]
    for col_name in _CONNECTOR_COLUMNS:
        if col_name not in columns:
            op.add_column(
                'user_profiles',
                sa.Column(col_name, sa.Boolean(), nullable=True, server_default=sa.text('false')),
            )


def downgrade() -> None:
    for col_name in _CONNECTOR_COLUMNS:
        op.drop_column('user_profiles', col_name)
