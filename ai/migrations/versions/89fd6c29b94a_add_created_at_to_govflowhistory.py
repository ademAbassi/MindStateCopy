"""add created_at  to govflowHistory

Revision ID: 89fd6c29b94a
Revises: d6e1aee30e4c
Create Date: 2026-02-05 17:11:14.645516

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '89fd6c29b94a'
down_revision: Union[str, Sequence[str], None] = 'd6e1aee30e4c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


from typing import Union, Sequence
from alembic import op
import sqlalchemy as sa


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    columns = [c["name"] for c in inspector.get_columns("govflow_history")]

    if "created_at" not in columns:
        # 1️⃣ Add column WITH server_default
        op.add_column(
            "govflow_history",
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("NOW()"),  # 🔥 THIS FIXES IT
                nullable=False,
            ),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    columns = [c["name"] for c in inspector.get_columns("govflow_history")]

    if "created_at" in columns:
        op.drop_column("govflow_history", "created_at")