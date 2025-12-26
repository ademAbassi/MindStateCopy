"""add workspace vector store + OpenAI file IDs and conversation workspace-files toggle

Revision ID: cd9e3511cfd4
Revises: 13c8d87ef93d
Create Date: 2025-12-26 14:40:40.142943

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'cd9e3511cfd4'
down_revision: Union[str, Sequence[str], None] = '13c8d87ef93d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on:  Union[str, Sequence[str], None] = None


def _has_table(table_name:  str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def upgrade() -> None:
    """Upgrade schema."""
    # Add column to conversations table
    if _has_table("conversations") and not _has_column("conversations", "enable_workspace_files"):
        op.add_column('conversations', sa.Column('enable_workspace_files', sa.Boolean(), nullable=True))

    # Add column to workspace_files table
    if _has_table("workspace_files") and not _has_column("workspace_files", "openai_file_id"):
        op.add_column('workspace_files', sa. Column('openai_file_id', sa.String(), nullable=True))

    # Add column to workspaces table
    if _has_table("workspaces") and not _has_column("workspaces", "vector_store_id"):
        op.add_column('workspaces', sa.Column('vector_store_id', sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    # Drop column from workspaces table
    if _has_table("workspaces") and _has_column("workspaces", "vector_store_id"):
        op.drop_column('workspaces', 'vector_store_id')

    # Drop column from workspace_files table
    if _has_table("workspace_files") and _has_column("workspace_files", "openai_file_id"):
        op.drop_column('workspace_files', 'openai_file_id')

    # Drop column from conversations table
    if _has_table("conversations") and _has_column("conversations", "enable_workspace_files"):
        op.drop_column('conversations', 'enable_workspace_files')