"""add agent_shares table

Revision ID: 1a2b3c4d5e6f
Revises: 0f4b7c8d9e10
Create Date: 2026-05-07
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "1a2b3c4d5e6f"
down_revision: Union[str, Sequence[str], None] = "0f4b7c8d9e10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "agent_shares" not in inspector.get_table_names():
        op.create_table(
            "agent_shares",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("agent_id", sa.Integer(), nullable=False),
            sa.Column("owner_user_id", sa.String(), nullable=False),
            sa.Column("target_user_id", sa.String(), nullable=False),
            sa.Column("created_by_user_id", sa.String(), nullable=False),
            sa.Column("access_level", sa.String(), nullable=False, server_default="use"),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(["agent_id"], ["agents.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("agent_id", "target_user_id", name="uq_agent_share_target"),
        )

    indexes = {idx["name"] for idx in inspector.get_indexes("agent_shares")}
    if "ix_agent_shares_agent_id" not in indexes:
        op.create_index("ix_agent_shares_agent_id", "agent_shares", ["agent_id"])
    if "ix_agent_shares_owner_user_id" not in indexes:
        op.create_index("ix_agent_shares_owner_user_id", "agent_shares", ["owner_user_id"])
    if "ix_agent_shares_target_user_id" not in indexes:
        op.create_index("ix_agent_shares_target_user_id", "agent_shares", ["target_user_id"])
    if "ix_agent_shares_created_by_user_id" not in indexes:
        op.create_index("ix_agent_shares_created_by_user_id", "agent_shares", ["created_by_user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "agent_shares" in inspector.get_table_names():
        indexes = {idx["name"] for idx in inspector.get_indexes("agent_shares")}
        for index_name in (
            "ix_agent_shares_created_by_user_id",
            "ix_agent_shares_target_user_id",
            "ix_agent_shares_owner_user_id",
            "ix_agent_shares_agent_id",
        ):
            if index_name in indexes:
                op.drop_index(index_name, table_name="agent_shares")
        op.drop_table("agent_shares")
