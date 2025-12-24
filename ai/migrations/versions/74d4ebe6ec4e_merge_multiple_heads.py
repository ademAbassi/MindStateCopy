"""merge multiple heads

Revision ID: 74d4ebe6ec4e
Revises: 4191aa939fd7, 7e385fabcb95, 9fc4d58b3770
Create Date: 2025-12-24 11:06:33.786783

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '74d4ebe6ec4e'
down_revision: Union[str, Sequence[str], None] = ('4191aa939fd7', '7e385fabcb95', '9fc4d58b3770')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
