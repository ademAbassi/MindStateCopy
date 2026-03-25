"""add github_repo_url to conversation

Revision ID: 9e98504c98c6
Revises: ebe401ab6520
Create Date: 2026-02-18 18:01:47.763911

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9e98504c98c6'
down_revision: Union[str, Sequence[str], None] = 'ebe401ab6520'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('conversations', sa.Column('github_repo_url', sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('conversations', 'github_repo_url')
