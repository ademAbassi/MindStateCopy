"""ajout champ client_id

Revision ID: b8db4b4f7149
Revises: 85c9c25a5d9e
Create Date: 2025-11-26 09:56:34.140906

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'b8db4b4f7149'
down_revision: Union[str, Sequence[str], None] = '85c9c25a5d9e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Safely add client_id to users if missing."""
    bind = op.get_bind()
    inspector = inspect(bind)

    columns = [col["name"] for col in inspector.get_columns("users")]

    if "client_id" not in columns:
        op.add_column(
            "users",
            sa.Column("client_id", sa.String(), nullable=True)
        )
        print("➕ Added users.client_id")
    else:
        print("✔ users.client_id already exists — skipping")


def downgrade() -> None:
    """Safely drop client_id from workspaces if it exists."""
    bind = op.get_bind()
    inspector = inspect(bind)

    columns = [col["name"] for col in inspector.get_columns("workspaces")]

    if "client_id" in columns:
        op.drop_column("workspaces", "client_id")
        print("🗑 Dropped workspaces.client_id")
    else:
        print("✔ workspaces.client_id does not exist — skipping")