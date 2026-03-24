"""Merge multiple heads into single head

Revision ID: m001_merge_all
Revises: c8d9e0f1a2b3, dfea8ff26d36
Create Date: 2026-03-22 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'm001_merge_all'
down_revision: Union[str, Sequence[str], None] = ('c8d9e0f1a2b3', 'dfea8ff26d36')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
