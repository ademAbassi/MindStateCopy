"""ajout champ messages dans  conversations

Revision ID: ada29be40f5a
Revises: 547da99f4691
Create Date: 2025-11-25 08:43:12.312995

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'ada29be40f5a'
down_revision: Union[str, Sequence[str], None] = '547da99f4691'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add messages column (JSONB array), nullable for now
    op.add_column(
        "conversations",
        sa.Column(
            "messages",
            postgresql.ARRAY(postgresql.JSONB(astext_type=sa.Text())),
            nullable=True
        )
    )

    # 2. Migrate last_message into messages array
    # Convert last_message into: [{"user_entry": null, "assistant_entry": last_message}]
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

    # 3. Now enforce NOT NULL (empty array fallback for old rows)
    op.execute("""
        UPDATE conversations
        SET messages = ARRAY[]::jsonb[]
        WHERE messages IS NULL;
    """)

    op.alter_column(
        "conversations",
        "messages",
        nullable=False,
        existing_type=postgresql.ARRAY(postgresql.JSONB)
    )

    # 4. Drop last_message safely
    #op.drop_column("conversations", "last_message")


def downgrade() -> None:
    # # 1. Recreate last_message
    # op.add_column(
    #     "conversations",
    #     sa.Column("last_message", sa.Text(), nullable=True)
    # )

    # # 2. Restore from last assistant entry in messages[]
    # op.execute("""
    #     UPDATE conversations
    #     SET last_message = messages[array_length(messages, 1)]->>'assistant_entry'
    #     WHERE array_length(messages, 1) > 0;
    # """)

    # 3. Drop messages
    op.drop_column("conversations", "messages")
