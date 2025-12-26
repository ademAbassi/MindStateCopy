"""add default worksapce

Revision ID: 13c8d87ef93d
Revises: ff99c0f7912b
Create Date: 2025-12-26 11:08:27.133729

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = '13c8d87ef93d'
down_revision: Union[str, Sequence[str], None] = 'ff99c0f7912b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    conn = op.get_bind()
    inspector = inspect(conn)

    # --- Safety: users table must exist
    if "users" not in inspector.get_table_names():
        return

    # --- 1. Add column if missing
    existing_columns = [c["name"] for c in inspector.get_columns("users")]
    if "default_workspace_id" not in existing_columns:
        op.add_column(
            "users",
            sa.Column("default_workspace_id", sa.String(), nullable=True),
        )

    # --- 2. Add index if missing
    index_name = "ix_users_default_workspace_id"
    existing_indexes = [i["name"] for i in inspector.get_indexes("users")]
    if index_name not in existing_indexes:
        op.create_index(index_name, "users", ["default_workspace_id"])

    # --- 3. Add FK if missing AND workspaces exists
    if "workspaces" in inspector.get_table_names():
        existing_fks = inspector.get_foreign_keys("users")

        fk_exists = any(
            fk["constrained_columns"] == ["default_workspace_id"]
            and fk["referred_table"] == "workspaces"
            for fk in existing_fks
        )

        if not fk_exists:
            op.create_foreign_key(
                constraint_name="fk_users_default_workspace_id_workspaces",
                source_table="users",
                referent_table="workspaces",
                local_cols=["default_workspace_id"],
                remote_cols=["id"],
                ondelete="RESTRICT",
                onupdate="CASCADE",
            )


def downgrade():
    conn = op.get_bind()
    inspector = inspect(conn)

    if "users" not in inspector.get_table_names():
        return

    # --- 1. Drop FK safely
    for fk in inspector.get_foreign_keys("users"):
        if (
            fk["constrained_columns"] == ["default_workspace_id"]
            and fk["referred_table"] == "workspaces"
        ):
            op.drop_constraint(fk["name"], "users", type_="foreignkey")
            break

    # --- 2. Drop index
    index_name = "ix_users_default_workspace_id"
    if index_name in [i["name"] for i in inspector.get_indexes("users")]:
        op.drop_index(index_name, table_name="users")

    # --- 3. Drop column
    if "default_workspace_id" in [
        c["name"] for c in inspector.get_columns("users")
    ]:
        op.drop_column("users", "default_workspace_id")