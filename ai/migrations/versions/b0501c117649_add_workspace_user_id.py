"""add workspace.user_id

Revision ID: b0501c117649
Revises: 60ac9dc6e54f
Create Date: 2025-11-24 08:45:32.014355

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b0501c117649'
down_revision: Union[str, Sequence[str], None] = '60ac9dc6e54f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    # --- SAFE ADD COLUMN (only if not already exists) ---
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    columns = [col["name"] for col in inspector.get_columns("workspaces")]

    if "user_id" not in columns:
        op.add_column(
            "workspaces",
            sa.Column("user_id", sa.String(), nullable=True)
        )

    # --- SAFE ADD INDEX ---
    indexes = [index["name"] for index in inspector.get_indexes("workspaces")]

    if "ix_workspaces_user_id" not in indexes:
        op.create_index(
            "ix_workspaces_user_id",
            "workspaces",
            ["user_id"],
        )

'''
def downgrade():
    # Only drop index/column if they exist
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    indexes = [index["name"] for index in inspector.get_indexes("workspaces")]
    if "ix_workspaces_user_id" in indexes:
        op.drop_index("ix_workspaces_user_id", table_name="workspaces")

    columns = [col["name"] for col in inspector.get_columns("workspaces")]
    if "user_id" in columns:
        op.drop_column("workspaces", "user_id")
'''