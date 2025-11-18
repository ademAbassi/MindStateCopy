"""merge conflicting heads

Revision ID: ab197eff42c8
Revises: a3a25a785b0a, 0bfad21c9ede
Create Date: 2025-11-18 16:23:35.742802

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ab197eff42c8'
down_revision: Union[str, Sequence[str], None] = ('a3a25a785b0a', '0bfad21c9ede')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
