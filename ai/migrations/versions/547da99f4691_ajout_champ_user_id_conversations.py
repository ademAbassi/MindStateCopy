"""ajout champ user_id conversations

Revision ID: 547da99f4691
Revises: b0501c117649
Create Date: 2025-11-25 08:17:50.459877

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '547da99f4691'
down_revision: Union[str, Sequence[str], None] = 'b0501c117649'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add user_id column safely without dropping anything."""

    # 1. Add column as nullable=True (safe for existing rows)
    op.add_column(
        "conversations",
        sa.Column("user_id", sa.String(), nullable=True)
    )

    # 2. Fill existing rows with a placeholder value
    #    Change to any default you prefer
    op.execute("UPDATE conversations SET user_id = 'unknown' WHERE user_id IS NULL")

    # 3. Alter column to nullable=False
    op.alter_column(
        "conversations",
        "user_id",
        existing_type=sa.String(),
        nullable=False
    )

    # 4. Add index (your model includes index=True)
    op.create_index(
        "ix_conversations_user_id",
        "conversations",
        ["user_id"]
    )


def downgrade() -> None:
    """Remove user_id column and index safely."""
    op.drop_index("ix_conversations_user_id", table_name="conversations")
    op.drop_column("conversations", "user_id")