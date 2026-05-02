"""add microsoft_account_type to user_profiles

Revision ID: d9e0f1a2b3c4
Revises: 13c8d87ef93d
Create Date: 2026-05-02 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'd9e0f1a2b3c4'
down_revision: Union[str, Sequence[str], None] = '13c8d87ef93d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    conn = op.get_bind()
    inspector = inspect(conn)

    # --- Safety: user_profiles table must exist
    if "user_profiles" not in inspector.get_table_names():
        return

    # --- 1. Add column if missing
    existing_columns = [c["name"] for c in inspector.get_columns("user_profiles")]
    if "microsoft_account_type" not in existing_columns:
        op.add_column(
            "user_profiles",
            sa.Column("microsoft_account_type", sa.String(length=16), nullable=True),
        )


def downgrade():
    conn = op.get_bind()
    inspector = inspect(conn)

    if "user_profiles" not in inspector.get_table_names():
        return

    # --- 1. Drop column safely
    existing_columns = [c["name"] for c in inspector.get_columns("user_profiles")]
    if "microsoft_account_type" in existing_columns:
        op.drop_column("user_profiles", "microsoft_account_type")
