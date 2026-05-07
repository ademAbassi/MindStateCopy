"""add client logo adjustment fields

Revision ID: 0f4b7c8d9e10
Revises: c8d9e0f1a2b3
Create Date: 2026-05-07 12:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0f4b7c8d9e10"
down_revision: Union[str, Sequence[str], None] = "c8d9e0f1a2b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_missing(table_name: str, column: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    if column.name not in existing:
        op.add_column(table_name, column)


def _drop_column_if_exists(table_name: str, column_name: str) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    if column_name in existing:
        op.drop_column(table_name, column_name)


def upgrade() -> None:
    _add_column_if_missing("clients", sa.Column("logo_scale", sa.Integer(), nullable=True))
    _add_column_if_missing("clients", sa.Column("logo_offset_x", sa.Integer(), nullable=True))
    _add_column_if_missing("clients", sa.Column("logo_offset_y", sa.Integer(), nullable=True))
    _add_column_if_missing("clients", sa.Column("icon_scale", sa.Integer(), nullable=True))
    _add_column_if_missing("clients", sa.Column("icon_offset_x", sa.Integer(), nullable=True))
    _add_column_if_missing("clients", sa.Column("icon_offset_y", sa.Integer(), nullable=True))


def downgrade() -> None:
    _drop_column_if_exists("clients", "icon_offset_y")
    _drop_column_if_exists("clients", "icon_offset_x")
    _drop_column_if_exists("clients", "icon_scale")
    _drop_column_if_exists("clients", "logo_offset_y")
    _drop_column_if_exists("clients", "logo_offset_x")
    _drop_column_if_exists("clients", "logo_scale")
