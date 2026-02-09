"""add email field to CV

Revision ID: 6dde4af97eda
Revises: 3d2d6b9be55d
Create Date: 2026-02-09 14:09:58.185301

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '6dde4af97eda'
down_revision: Union[str, Sequence[str], None] = '3d2d6b9be55d'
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
    # Add email column if table exists and column doesn't exist
    if _has_table("cvs") and not _has_column("cvs", "email"):
        op.add_column('cvs', sa.Column('email', sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    # Drop email column if table exists and column exists
    if _has_table("cvs") and _has_column("cvs", "email"):
        op.drop_column('cvs', 'email')
