"""ajout workspaceFile

Revision ID: a5ebc9c6f924
Revises: 3f67de1dbd39
Create Date: 2025-12-03 12:26:36.020443

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a5ebc9c6f924'
down_revision: Union[str, Sequence[str], None] = '3f67de1dbd39'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    bind = op.get_bind()
    insp = sa.inspect(bind)

    # Create workspace_files table only if it doesn't already exist
    if "workspace_files" not in insp.get_table_names():
        op.create_table(
            "workspace_files",
            sa.Column("id", sa.String(), primary_key=True, nullable=False),
            sa.Column(
                "workspace_id",
                sa.String(),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("filename", sa.String(), nullable=False),
            sa.Column("content_type", sa.String(), nullable=True),
            sa.Column("object_path", sa.String(), nullable=False, unique=True),
            sa.Column("uploaded_by", sa.String(), nullable=True),
            # TimestampMixin-style columns (adapt if your mixin is different)
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
        )

        op.create_index(
            "ix_workspace_files_workspace_id",
            "workspace_files",
            ["workspace_id"],
        )
        op.create_index(
            "ix_workspace_files_uploaded_by",
            "workspace_files",
            ["uploaded_by"],
        )

    # No schema change needed for Workspace.files relationship – it's ORM-only


def downgrade() -> None:
    """Downgrade schema."""
    pass
