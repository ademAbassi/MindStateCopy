"""add name & phone number fields to CV table

Revision ID: 1dc57dde02e5
Revises: 6dde4af97eda
Create Date: 2026-02-09 14:59:51.967092

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '1dc57dde02e5'
down_revision: Union[str, Sequence[str], None] = '6dde4af97eda'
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
    # Add name column if table exists and column doesn't exist
    if _has_table("cvs") and not _has_column("cvs", "name"):
        op.add_column('cvs', sa.Column('name', sa.String(), nullable=True))

    # Add phone column if table exists and column doesn't exist
    if _has_table("cvs") and not _has_column("cvs", "phone"):
        op.add_column('cvs', sa.Column('phone', sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    # Drop phone column if table exists and column exists
    if _has_table("cvs") and _has_column("cvs", "phone"):
        op.drop_column('cvs', 'phone')

    # Drop name column if table exists and column exists
    if _has_table("cvs") and _has_column("cvs", "name"):
        op.drop_column('cvs', 'name')