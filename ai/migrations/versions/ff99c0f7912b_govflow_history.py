"""govflow_history

Revision ID: ff99c0f7912b
Revises: 7a7e5f61d310
Create Date: 2025-12-25 16:00:03.157684

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'ff99c0f7912b'
down_revision: Union[str, Sequence[str], None] = '7a7e5f61d310'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    if "govflow_history" not in inspector.get_table_names():
        op.create_table(
            "govflow_history",
            sa.Column("id", sa.Integer, primary_key=True, index=True),
            sa.Column("session_id", sa.Text, index=True),
            sa.Column("message", sa.Text),
        )
        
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
