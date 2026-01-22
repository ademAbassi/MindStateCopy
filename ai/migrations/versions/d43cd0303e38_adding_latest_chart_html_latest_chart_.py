"""adding latest_chart_html & latest_chart_image columns to insight_conversations table

Revision ID: d43cd0303e38
Revises: fd70915bceac
Create Date:  2026-01-22 11:48:44.790995

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = 'd43cd0303e38'
down_revision:  Union[str, Sequence[str], None] = 'fd70915bceac'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op. get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector. has_table(table_name):
        return False
    cols = inspector.get_columns(table_name)
    return any(c["name"] == column_name for c in cols)


def upgrade() -> None:
    """Upgrade schema."""
    # Add latest_chart_html column if table exists and column doesn't exist
    if _has_table("insight_conversations") and not _has_column("insight_conversations", "latest_chart_html"):
        op.add_column('insight_conversations', sa.Column('latest_chart_html', sa.Text(), nullable=True))

    # Add latest_chart_image column if table exists and column doesn't exist
    if _has_table("insight_conversations") and not _has_column("insight_conversations", "latest_chart_image"):
        op.add_column('insight_conversations', sa.Column('latest_chart_image', sa.Text(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    # Drop latest_chart_image column if table exists and column exists
    if _has_table("insight_conversations") and _has_column("insight_conversations", "latest_chart_image"):
        op.drop_column('insight_conversations', 'latest_chart_image')

    # Drop latest_chart_html column if table exists and column exists
    if _has_table("insight_conversations") and _has_column("insight_conversations", "latest_chart_html"):
        op.drop_column('insight_conversations', 'latest_chart_html')