"""ajout champ user_id conversations

Revision ID: 547da99f4691
Revises: b0501c117649
Create Date: 2025-11-25 08:17:50.459877
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

# revision identifiers
revision: str = "547da99f4691"
down_revision: Union[str, Sequence[str], None] = "b0501c117649"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add user_id column only if it does not already exist."""

    bind = op.get_bind()
    inspector = Inspector.from_engine(bind)

    # --- Check if column already exists ---
    columns = [col["name"] for col in inspector.get_columns("conversations")]

    if "user_id" not in columns:
        # 1. Add column nullable=True
        op.add_column(
            "conversations",
            sa.Column("user_id", sa.String(), nullable=True)
        )

        # 2. Fill existing rows with default placeholder
        op.execute(
            "UPDATE conversations SET user_id = 'unknown' WHERE user_id IS NULL"
        )

        # 3. Alter column to nullable=False
        op.alter_column(
            "conversations",
            "user_id",
            existing_type=sa.String(),
            nullable=False,
        )

    # --- Check if index exists before creating it ---
    existing_indexes = [idx["name"] for idx in inspector.get_indexes("conversations")]

    if "ix_conversations_user_id" not in existing_indexes:
        op.create_index(
            "ix_conversations_user_id",
            "conversations",
            ["user_id"]
        )


def downgrade() -> None:
    pass
