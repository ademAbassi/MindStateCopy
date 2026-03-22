"""Add job_title to users

Revision ID: a1b2c3d4e5f6
Revises: 3b15b67ad393
Create Date: 2026-03-21 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'c3d4e5f6g7h8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = [c['name'] for c in inspect(bind).get_columns('users')]
    if 'job_title' not in columns:
        op.add_column('users', sa.Column('job_title', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'job_title')
