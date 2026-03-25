"""add enable_outlook_mcp to conversation

Revision ID: 5e6e6cfb84ec
Revises: 9e98504c98c6
Create Date: 2026-02-18 18:34:46.413852

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5e6e6cfb84ec'
down_revision: Union[str, Sequence[str], None] = '9e98504c98c6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('conversations', sa.Column('enable_outlook_mcp', sa.Boolean(), nullable=True, server_default='false'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('conversations', 'enable_outlook_mcp')
