"""merge_migration_heads

Revision ID: 59088fdd321c
Revises: add_custom_kpi_table, ef274ac8884c
Create Date: 2026-01-21 16:18:22.685287

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '59088fdd321c'
down_revision: Union[str, Sequence[str], None] = ('add_custom_kpi_table', 'ef274ac8884c')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
