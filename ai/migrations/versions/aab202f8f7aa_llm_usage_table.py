"""llm usage table

Revision ID: aab202f8f7aa
Revises: c5320ae827b3
Create Date: 2026-02-11 11:40:24.306540

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'aab202f8f7aa'
down_revision: Union[str, Sequence[str], None] = 'c5320ae827b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.rename_table("openai_usage", "llm_usage")


def downgrade() -> None:
    op.rename_table("llm_usage", "openai_usage")
