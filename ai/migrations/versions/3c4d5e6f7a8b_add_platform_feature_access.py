"""add platform_feature_access table

Revision ID: 3c4d5e6f7a8b
Revises: 2b3c4d5e6f7a
Create Date: 2026-05-07
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision: str = "3c4d5e6f7a8b"
down_revision: Union[str, Sequence[str], None] = "2b3c4d5e6f7a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "platform_feature_access" not in inspector.get_table_names():
        op.create_table(
            "platform_feature_access",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("feature_key", sa.String(), nullable=False),
            sa.Column("resource_id", sa.String(), nullable=False, server_default="*"),
            sa.Column("granted_by_user_id", sa.String(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id", "feature_key", "resource_id", name="uq_platform_feature_access"),
        )

    indexes = {idx["name"] for idx in inspector.get_indexes("platform_feature_access")}
    if "ix_platform_feature_access_user_id" not in indexes:
        op.create_index("ix_platform_feature_access_user_id", "platform_feature_access", ["user_id"])
    if "ix_platform_feature_access_feature_key" not in indexes:
        op.create_index("ix_platform_feature_access_feature_key", "platform_feature_access", ["feature_key"])
    if "ix_platform_feature_access_granted_by_user_id" not in indexes:
        op.create_index("ix_platform_feature_access_granted_by_user_id", "platform_feature_access", ["granted_by_user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "platform_feature_access" in inspector.get_table_names():
        indexes = {idx["name"] for idx in inspector.get_indexes("platform_feature_access")}
        for index_name in (
            "ix_platform_feature_access_granted_by_user_id",
            "ix_platform_feature_access_feature_key",
            "ix_platform_feature_access_user_id",
        ):
            if index_name in indexes:
                op.drop_index(index_name, table_name="platform_feature_access")
        op.drop_table("platform_feature_access")
