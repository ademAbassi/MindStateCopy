"""Merge heads after revert

Revision ID: 0b506e8f75cf
Revises: e52951822d32, d3f7a1b2c456
Create Date: 2026-02-18 13:28:57.239986

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0b506e8f75cf'
down_revision: Union[str, Sequence[str], None] = ('e52951822d32', 'd3f7a1b2c456')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
