"""Add conversation feedback table

Revision ID: 4d5e6f7a8b9c
Revises: 3c4d5e6f7a8b
Create Date: 2026-05-08 14:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4d5e6f7a8b9c"
down_revision: Union[str, Sequence[str], None] = "3c4d5e6f7a8b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "conversation_feedback",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("conversation_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("client_id", sa.String(), nullable=True),
        sa.Column("workspace_id", sa.String(), nullable=True),
        sa.Column("agent_id", sa.String(), nullable=True),
        sa.Column("feedback", sa.String(), nullable=False),
        sa.Column("message_index", sa.Integer(), nullable=True),
        sa.Column("user_prompt", sa.Text(), nullable=True),
        sa.Column("assistant_response", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_conversation_feedback_agent_id"), "conversation_feedback", ["agent_id"], unique=False)
    op.create_index(op.f("ix_conversation_feedback_client_id"), "conversation_feedback", ["client_id"], unique=False)
    op.create_index(op.f("ix_conversation_feedback_conversation_id"), "conversation_feedback", ["conversation_id"], unique=False)
    op.create_index(op.f("ix_conversation_feedback_feedback"), "conversation_feedback", ["feedback"], unique=False)
    op.create_index(op.f("ix_conversation_feedback_user_id"), "conversation_feedback", ["user_id"], unique=False)
    op.create_index(op.f("ix_conversation_feedback_workspace_id"), "conversation_feedback", ["workspace_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_conversation_feedback_workspace_id"), table_name="conversation_feedback")
    op.drop_index(op.f("ix_conversation_feedback_user_id"), table_name="conversation_feedback")
    op.drop_index(op.f("ix_conversation_feedback_feedback"), table_name="conversation_feedback")
    op.drop_index(op.f("ix_conversation_feedback_conversation_id"), table_name="conversation_feedback")
    op.drop_index(op.f("ix_conversation_feedback_client_id"), table_name="conversation_feedback")
    op.drop_index(op.f("ix_conversation_feedback_agent_id"), table_name="conversation_feedback")
    op.drop_table("conversation_feedback")
