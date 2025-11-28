"""ajout champ messages dans conversations

Revision ID: ada29be40f5a
Revises: 547da99f4691
Create Date: 2025-11-25 08:43:12.312995
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy.engine.reflection import Inspector


revision: str = "ada29be40f5a"
down_revision: Union[str, Sequence[str], None] = "547da99f4691"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = Inspector.from_engine(bind)

    # Get existing columns
    existing_columns = [col["name"] for col in inspector.get_columns("conversations")]

    # ---------------------------------------------------------------------
    # 1. Add messages column only if NOT EXISTS
    # ---------------------------------------------------------------------
    if "messages" not in existing_columns:
        op.add_column(
            "conversations",
            sa.Column(
                "messages",
                postgresql.ARRAY(
                    postgresql.JSONB(astext_type=sa.Text())
                ),
                nullable=True,
            ),
        )

        # -----------------------------------------------------------------
        # 2. Fill messages array using last_message only if column was added
        # -----------------------------------------------------------------
        op.execute("""
                   UPDATE conversations
                   SET messages = ARRAY[
                       jsonb_build_object(
                               'user_entry', NULL,
                               'assistant_entry', last_message
                       )
                       ]
                   WHERE last_message IS NOT NULL;
                   """)

        # -----------------------------------------------------------------
        # 3. Replace NULL messages with empty JSONB array
        # -----------------------------------------------------------------
        op.execute("""
                   UPDATE conversations
                   SET messages = ARRAY[]::jsonb[]
                   WHERE messages IS NULL;
                   """)

        # -----------------------------------------------------------------
        # 4. Enforce NOT NULL
        # -----------------------------------------------------------------
        op.alter_column(
            "conversations",
            "messages",
            nullable=False,
            existing_type=postgresql.ARRAY(postgresql.JSONB),
        )


def downgrade() -> None:
    pass
