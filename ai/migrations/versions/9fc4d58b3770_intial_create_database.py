"""intial create database

Revision ID: 9fc4d58b3770
Revises: 
Create Date: 2025-12-23 14:56:22.165653

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '9fc4d58b3770'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    conn = op.get_bind()
    inspector = inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("users")}
    is_sqlite = conn.dialect.name == "sqlite"

    # --- Add 'role' column if missing ---
    if "role" not in columns:
        role_col = sa.Column("role", sa.String(), nullable=True, server_default=sa.text("'user'"))
        if is_sqlite:
            # batch_alter_table is required for SQLite
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.add_column(role_col)
        else:
            op.add_column("users", role_col)

    # --- Add 'profile_image' column if missing ---
    if "profile_image" not in columns:
        pi_col = sa.Column("profile_image", sa.String(), nullable=True)
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.add_column(pi_col)
        else:
            op.add_column("users", pi_col)

    # Refresh inspector/columns because we may have altered the table
    inspector = inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("users")}

    # --- Drop 'prompt' column if it exists ---
    if "prompt" in columns:
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.drop_column("prompt")
        else:
            op.drop_column("users", "prompt")

    # --- Drop 'selected_agent' column if it exists ---
    if "selected_agent" in columns:
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.drop_column("selected_agent")
        else:
            op.drop_column("users", "selected_agent")


def downgrade():
    conn = op.get_bind()
    inspector = inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("users")}
    is_sqlite = conn.dialect.name == "sqlite"

    # --- Re-create 'prompt' column if missing (downgrade) ---
    if "prompt" not in columns:
        prompt_col = sa.Column("prompt", sa.Text(), nullable=True)
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.add_column(prompt_col)
        else:
            op.add_column("users", prompt_col)

    # --- Re-create 'selected_agent' column if missing (downgrade) ---
    if "selected_agent" not in columns:
        sa_col = sa.Column("selected_agent", sa.String(), nullable=True)
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.add_column(sa_col)
        else:
            op.add_column("users", sa_col)

    # Refresh inspector/columns
    inspector = inspect(conn)
    columns = {c["name"] for c in inspector.get_columns("users")}

    # --- Drop 'profile_image' if present ---
    if "profile_image" in columns:
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.drop_column("profile_image")
        else:
            op.drop_column("users", "profile_image")

    # --- Drop 'role' if present ---
    if "role" in columns:
        if is_sqlite:
            with op.batch_alter_table("users", recreate="auto") as batch_op:
                batch_op.drop_column("role")
        else:
            op.drop_column("users", "role")
