"""safely restore server defaults for user limits

Revision ID: dfea8ff26d36
Revises: bf9432f78ee8
Create Date: 2026-02-23 09:08:30.240409

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'dfea8ff26d36'
down_revision: Union[str, Sequence[str], None] = 'bf9432f78ee8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def column_exists(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    columns = [col["name"] for col in inspector.get_columns(table_name)]
    return column_name in columns


def upgrade() -> None:
    if column_exists("users", "costs_limit"):
        op.alter_column(
            "users",
            "costs_limit",
            server_default=sa.text("5.0"),
        )

    if column_exists("users", "requests_limit"):
        op.alter_column(
            "users",
            "requests_limit",
            server_default=sa.text("1000"),
        )


def downgrade() -> None:
    if column_exists("users", "costs_limit"):
        op.alter_column(
            "users",
            "costs_limit",
            server_default=None,
        )

    if column_exists("users", "requests_limit"):
        op.alter_column(
            "users",
            "requests_limit",
            server_default=None,
        )
