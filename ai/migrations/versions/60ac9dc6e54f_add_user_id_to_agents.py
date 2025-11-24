"""Add user_id to agents

Revision ID: 60ac9dc6e54f
Revises: 8ff321bbd40b
Create Date: 2025-11-19 12:04:39.765739
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers
revision: str = '60ac9dc6e54f'
down_revision: Union[str, Sequence[str], None] = '8ff321bbd40b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)

    columns = [col["name"] for col in inspector.get_columns("agents")]

    # --- 1. Add column only if it does NOT exist ---
    if "user_id" not in columns:
        op.add_column("agents", sa.Column("user_id", sa.String(), nullable=True))

        # Fill default only for new column
        op.execute("UPDATE agents SET user_id = 'system' WHERE user_id IS NULL")

        # Make column NOT NULL
        op.alter_column("agents", "user_id", nullable=False)
    else:
        # Column exists → ensure NOT NULL (optional)
        # op.alter_column("agents", "user_id", nullable=False)
        pass

    # --- 2. Create unique constraint only if it does NOT exist ---
    existing_constraints = inspector.get_unique_constraints("agents")
    constraint_names = {c["name"] for c in existing_constraints}

    if "uq_agent_name_user" not in constraint_names:
        op.create_unique_constraint(
            "uq_agent_name_user",
            "agents",
            ["name", "user_id"]
        )
