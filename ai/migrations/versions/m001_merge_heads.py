"""Bridge legacy migration head into the main chain

Revision ID: m001_merge_all
Revises: 17f22259da18
Create Date: 2026-03-22 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'm001_merge_all'
down_revision: Union[str, Sequence[str], None] = '17f22259da18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
