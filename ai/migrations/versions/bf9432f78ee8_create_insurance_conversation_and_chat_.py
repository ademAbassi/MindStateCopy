"""create insurance conversation and chat tables

Revision ID: bf9432f78ee8
Revises: 7g8h9i0j1k2l
Create Date: 2026-02-20 11:48:37.448291

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'bf9432f78ee8'
down_revision: Union[str, Sequence[str], None] = '7g8h9i0j1k2l'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    # -----------------------------
    # insurance_conversations
    # -----------------------------
    if "insurance_conversations" not in inspector.get_table_names():
        op.create_table(
            "insurance_conversations",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("title", sa.String(), nullable=True),
            sa.Column("uploaded_file_path", sa.String(), nullable=True),
            sa.Column("uploaded_filename", sa.String(), nullable=True),
            sa.Column("edited_file_path", sa.String(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )

        op.create_index(
            "ix_insurance_conversations_user_id",
            "insurance_conversations",
            ["user_id"],
        )

    # -----------------------------
    # insurance_chat
    # -----------------------------
    if "insurance_chat" not in inspector.get_table_names():
        op.create_table(
            "insurance_chat",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("session_id", sa.Text(), nullable=True),
            sa.Column("message", sa.Text(), nullable=True),
        )

        op.create_index(
            "ix_insurance_chat_session_id",
            "insurance_chat",
            ["session_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    if "insurance_chat" in inspector.get_table_names():
        op.drop_index("ix_insurance_chat_session_id", table_name="insurance_chat")
        op.drop_table("insurance_chat")

    if "insurance_conversations" in inspector.get_table_names():
        op.drop_index(
            "ix_insurance_conversations_user_id",
            table_name="insurance_conversations",
        )
        op.drop_table("insurance_conversations")