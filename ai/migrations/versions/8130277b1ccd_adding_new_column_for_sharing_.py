"""adding new column for sharing conversation

Revision ID: 8130277b1ccd
Revises: 17f22259da18
Create Date: 2026-03-02 10:06:34.018972

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '8130277b1ccd'
down_revision: Union[str, Sequence[str], None] = '17f22259da18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def upgrade() -> None:
    """Upgrade schema."""
    if _has_table("conversations") and not _has_column("conversations", "is_shared"):
        op.add_column('conversations', sa.Column('is_shared', sa.Boolean(), nullable=False, server_default=sa.text("false")))


def downgrade() -> None:
    """Downgrade schema."""
    if _has_table("conversations") and _has_column("conversations", "is_shared"):
        op.drop_column('conversations', 'is_shared')