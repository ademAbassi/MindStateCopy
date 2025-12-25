"""add database models for LangChain migration

Revision ID: 7a7e5f61d310
Revises: 850937704b09
Create Date: 2025-12-25 12:18:04.351079

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '7a7e5f61d310'
down_revision: Union[str, Sequence[str], None] = '850937704b09'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def _has_index(table_name: str, index_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)


def upgrade() -> None:
    """Upgrade schema."""
    # 1) Create table if missing
    if not _has_table("generic_agent_history"):
        op.create_table(
            "generic_agent_history",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("session_id", sa.Text(), nullable=True),
            sa.Column("message", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )

    # 2) Create indexes if missing
    idx_id = op.f("ix_generic_agent_history_id")
    idx_session = op.f("ix_generic_agent_history_session_id")

    if _has_table("generic_agent_history") and not _has_index("generic_agent_history", idx_id):
        op.create_index(idx_id, "generic_agent_history", ["id"], unique=False)

    if _has_table("generic_agent_history") and not _has_index("generic_agent_history", idx_session):
        op.create_index(idx_session, "generic_agent_history", ["session_id"], unique=False)

    # 3) Add columns if missing
    if not _has_column("conversations", "vector_store_id"):
        op.add_column("conversations", sa.Column("vector_store_id", sa.String(), nullable=True))

    if not _has_column("conversations", "openai_file_ids"):
        op.add_column(
            "conversations",
            sa.Column("openai_file_ids", postgresql.ARRAY(sa.String()), nullable=True),
        )


def downgrade() -> None:
    """Downgrade schema."""
    # Drop columns only if present
    if _has_table("conversations") and _has_column("conversations", "openai_file_ids"):
        op.drop_column("conversations", "openai_file_ids")

    if _has_table("conversations") and _has_column("conversations", "vector_store_id"):
        op.drop_column("conversations", "vector_store_id")

    # Drop indexes/table only if present
    idx_session = op.f("ix_generic_agent_history_session_id")
    idx_id = op.f("ix_generic_agent_history_id")

    if _has_table("generic_agent_history") and _has_index("generic_agent_history", idx_session):
        op.drop_index(idx_session, table_name="generic_agent_history")

    if _has_table("generic_agent_history") and _has_index("generic_agent_history", idx_id):
        op.drop_index(idx_id, table_name="generic_agent_history")

    if _has_table("generic_agent_history"):
        op.drop_table("generic_agent_history")