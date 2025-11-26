"""ajout champ client_id

Revision ID: b8db4b4f7149
Revises: 85c9c25a5d9e
Create Date: 2025-11-26 09:56:34.140906

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b8db4b4f7149'
down_revision: Union[str, Sequence[str], None] = '85c9c25a5d9e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("client_id", sa.String(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("workspaces", "client_id")