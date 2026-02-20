"""add enable_sharepoint_mcp to conversation

Revision ID: 7g8h9i0j1k2l
Revises: 5f7a8e9c1d2e
Create Date: 2026-02-20 14:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7g8h9i0j1k2l'
down_revision: Union[str, Sequence[str], None] = '5f7a8e9c1d2e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('conversations', sa.Column('enable_sharepoint_mcp', sa.Boolean(), nullable=True, server_default='false'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('conversations', 'enable_sharepoint_mcp')

