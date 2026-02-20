"""add enable_teams_mcp to conversation

Revision ID: 5f7a8e9c1d2e
Revises: 5e6e6cfb84ec
Create Date: 2026-02-19 10:15:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5f7a8e9c1d2e'
down_revision: Union[str, Sequence[str], None] = '5e6e6cfb84ec'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('conversations', sa.Column('enable_teams_mcp', sa.Boolean(), nullable=True, server_default='false'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('conversations', 'enable_teams_mcp')

