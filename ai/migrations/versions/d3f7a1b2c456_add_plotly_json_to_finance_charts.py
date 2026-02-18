"""add plotly_json to finance_charts

Revision ID: d3f7a1b2c456
Revises: ce94b52cdf57
Create Date: 2026-02-16 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd3f7a1b2c456'
down_revision: Union[str, None] = 'ce94b52cdf57'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('finance_charts', sa.Column('plotly_json', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('finance_charts', 'plotly_json')
