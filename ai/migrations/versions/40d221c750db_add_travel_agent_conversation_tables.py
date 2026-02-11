from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '40d221c750db'
down_revision: Union[str, Sequence[str], None] = 'b5faed632a09'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def table_exists(table_name: str) -> bool:
    """Check if a table exists."""
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    # Enable UUID extension (PostgreSQL)
    op.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";')

    # -------------------------------------------------
    # travel_conversations
    # -------------------------------------------------
    if not table_exists('travel_conversations'):
        op.create_table(
            "travel_conversations",
            sa.Column(
                "id",
                postgresql.UUID(as_uuid=True),
                primary_key=True,
                server_default=sa.text("uuid_generate_v4()"),
            ),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("title", sa.String(), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(),
                server_default=sa.text("NOW()"),
                nullable=False,
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(),
                server_default=sa.text("NOW()"),
                nullable=False,
            ),
        )

        op.create_index(
            "ix_travel_conversations_user_id",
            "travel_conversations",
            ["user_id"],
        )

    # -------------------------------------------------
    # travel_agent_chat (LangChain managed)
    # -------------------------------------------------
    if not table_exists('travel_agent_chat'):
        op.create_table(
            "travel_agent_chat",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "session_id",
                postgresql.UUID(as_uuid=True),  # <- changed from sa.Text()
                nullable=True,
            ),
            sa.Column(
                "message",
                postgresql.JSONB(),
                nullable=True,
            ),
        )

        op.create_index(
            "ix_travel_agent_chat_session_id",
            "travel_agent_chat",
            ["session_id"],
        )


def downgrade() -> None:
    op.drop_index("ix_travel_agent_chat_session_id", table_name="travel_agent_chat")
    op.drop_table("travel_agent_chat")

    op.drop_index("ix_travel_conversations_user_id", table_name="travel_conversations")
    op.drop_table("travel_conversations")
