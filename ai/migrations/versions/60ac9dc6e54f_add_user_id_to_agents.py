"""Add user_id to agents

Revision ID: 60ac9dc6e54f
Revises: 8ff321bbd40b
Create Date: 2025-11-19 12:04:39.765739

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '60ac9dc6e54f'
down_revision: Union[str, Sequence[str], None] = '8ff321bbd40b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade():
    # 1. Add the column as NULLABLE first
    op.add_column(
        "agents",
        sa.Column("user_id", sa.String(), nullable=True)
    )

    # 2. Assign a default user_id for old rows (if needed)
    # If all existing agents belong to a system/admin user:
    op.execute("UPDATE agents SET user_id = 'system' WHERE user_id IS NULL")

    # 3. Now enforce NOT NULL
    op.alter_column("agents", "user_id", nullable=False)

    # 4. Add new unique constraint (name + user_id)
    op.create_unique_constraint(
        "uq_agent_name_user",
        "agents",
        ["name", "user_id"]
    )


def downgrade():
    op.drop_constraint("uq_agent_name_user", "agents", type_="unique")
