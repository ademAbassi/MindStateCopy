"""add users requests and costs

Revision ID: 30d26f600c50
Revises: 6a5c12266ec6
Create Date: 2026-01-29 14:55:13.349148

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '30d26f600c50'
down_revision: Union[str, Sequence[str], None] = '6a5c12266ec6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(
            sa.Column(
                "requests",
                sa.Integer(),
                nullable=True
            )
        )
        batch.add_column(
            sa.Column(
                "costs",
                sa.Integer(),
                nullable=True
            )
        )

    op.execute("""
        UPDATE users
        SET requests = 0,
            costs = 0
        WHERE requests IS NULL
    """)


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("costs")
        batch.drop_column("requests")
