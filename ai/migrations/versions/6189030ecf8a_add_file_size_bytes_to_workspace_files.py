"""add file_size_bytes to workspace_files

Revision ID: 6189030ecf8a
Revises: 30d26f600c50
Create Date: 2026-02-02 11:51:05.904656
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = "6189030ecf8a"
down_revision: Union[str, Sequence[str], None] = "30d26f600c50"
branch_labels = None
depends_on = None

TABLE_NAME = "workspace_files"
COLUMN_NAME = "file_size_bytes"


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)

    # Ensure table exists
    tables = inspector.get_table_names()
    if TABLE_NAME not in tables:
        return

    # Check existing columns
    columns = [col["name"] for col in inspector.get_columns(TABLE_NAME)]

    if COLUMN_NAME not in columns:
        op.add_column(
            TABLE_NAME,
            sa.Column(COLUMN_NAME, sa.Integer(), nullable=True)
        )


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)

    # Ensure table exists
    tables = inspector.get_table_names()
    if TABLE_NAME not in tables:
        return

    # Check existing columns
    columns = [col["name"] for col in inspector.get_columns(TABLE_NAME)]

    if COLUMN_NAME in columns:
        op.drop_column(TABLE_NAME, COLUMN_NAME)
