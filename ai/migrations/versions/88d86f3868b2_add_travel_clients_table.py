"""add travel clients table

Revision ID: 88d86f3868b2
Revises: 477c36bae1e4
Create Date: 2026-01-19 11:52:50.604623

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '88d86f3868b2'
down_revision: Union[str, Sequence[str], None] = '477c36bae1e4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "travel_clients",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("first_name", sa.String(length=100), nullable=False),
        sa.Column("last_name", sa.String(length=100), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("user_id", sa.String(), nullable=True),
    )

    op.create_index("ix_clients_user_id", "travel_clients", ["user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    # Drop index if it exists
    indexes = [i["name"] for i in inspector.get_indexes("travel_clients")]
    if "ix_clients_user_id" in indexes:
        op.drop_index("ix_clients_user_id", table_name="travel_clients")

    # Drop table if it exists
    tables = inspector.get_table_names()
    if "travel_clients" in tables:
        op.drop_table("travel_clients")