"""add_user_id_and_created_at_to_govflow_history

Revision ID: caa8301a098d
Revises: 74d4ebe6ec4e
Create Date: 2025-12-24 14:49:48.280580

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'caa8301a098d'
down_revision: Union[str, Sequence[str], None] = '74d4ebe6ec4e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    
    columns = [col["name"] for col in inspector.get_columns("govflow_history")]

    if "user_id" not in columns:
        op.add_column(
            "govflow_history",
            sa.Column("user_id", sa.String(), nullable=True)  
        )

    if "created_at" not in columns:
        op.add_column(
            "govflow_history",
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),  
                server_default=sa.func.now(),
                nullable=False
            )
        )

def downgrade() -> None:
    """Downgrade schema."""
    pass
