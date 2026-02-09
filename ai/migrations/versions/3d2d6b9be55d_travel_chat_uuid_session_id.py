"""travel chat uuid session_id

Revision ID: 3d2d6b9be55d
Revises: 76aee00fc7ed
Create Date: 2026-02-09 13:42:05.534760

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = '3d2d6b9be55d'
down_revision: Union[str, Sequence[str], None] = '76aee00fc7ed'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE travel_agent_chat
        ALTER COLUMN session_id
        TYPE uuid
        USING session_id::uuid;
    """)

def downgrade() -> None:
    op.execute("""
        ALTER TABLE travel_agent_chat
        ALTER COLUMN session_id
        TYPE text;
    """)

