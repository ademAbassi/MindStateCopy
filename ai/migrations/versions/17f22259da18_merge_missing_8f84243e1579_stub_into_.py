"""merge missing 8f84243e1579 stub into main chain

Revision ID: 17f22259da18
Revises: 8f84243e1579, dfea8ff26d36
Create Date: 2026-02-24 13:04:25.549654

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '17f22259da18'
down_revision: Union[str, Sequence[str], None] = ('8f84243e1579', 'dfea8ff26d36')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
