"""Add durable user memories

Revision ID: 5e6f7a8b9c0d
Revises: 4d5e6f7a8b9c
Create Date: 2026-05-08 14:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "5e6f7a8b9c0d"
down_revision: Union[str, Sequence[str], None] = "4d5e6f7a8b9c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_memories",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("client_id", sa.String(), nullable=True),
        sa.Column("workspace_id", sa.String(), nullable=True),
        sa.Column("agent_id", sa.String(), nullable=True),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("source_conversation_id", sa.String(), nullable=True),
        sa.Column("last_used_at", sa.DateTime(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_user_memories_agent_id"), "user_memories", ["agent_id"], unique=False)
    op.create_index(op.f("ix_user_memories_client_id"), "user_memories", ["client_id"], unique=False)
    op.create_index(op.f("ix_user_memories_is_active"), "user_memories", ["is_active"], unique=False)
    op.create_index(op.f("ix_user_memories_source_conversation_id"), "user_memories", ["source_conversation_id"], unique=False)
    op.create_index(op.f("ix_user_memories_type"), "user_memories", ["type"], unique=False)
    op.create_index(op.f("ix_user_memories_user_id"), "user_memories", ["user_id"], unique=False)
    op.create_index(op.f("ix_user_memories_workspace_id"), "user_memories", ["workspace_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_user_memories_workspace_id"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_user_id"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_type"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_source_conversation_id"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_is_active"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_client_id"), table_name="user_memories")
    op.drop_index(op.f("ix_user_memories_agent_id"), table_name="user_memories")
    op.drop_table("user_memories")
