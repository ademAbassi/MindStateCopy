"""drop client_id from workspaces

Revision ID: 3f67de1dbd39
Revises: b8db4b4f7149
Create Date: 2025-11-26 12:10:10.365276

"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '3f67de1dbd39'
down_revision: Union[str, Sequence[str], None] = 'b8db4b4f7149'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Safely drop client_id from workspaces if it exists."""
    bind = op.get_bind()
    inspector = inspect(bind)

    columns = [col["name"] for col in inspector.get_columns("workspaces")]

    if "client_id" in columns:
        op.drop_column("workspaces", "client_id")
        print("🗑 Dropped workspaces.client_id")
    else:
        print("✔ workspaces.client_id does not exist — skipping")


def downgrade() -> None:
    """Downgrade schema."""
    pass
