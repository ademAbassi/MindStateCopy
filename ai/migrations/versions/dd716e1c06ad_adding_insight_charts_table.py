"""adding insight_charts table
 Revision ID: dd716e1c06ad
Revises: 30d26f600c50
Create Date: 2026-02-09 11:13:54.867335
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect
# revision identifiers, used by Alembic.
revision: str = 'dd716e1c06ad'
down_revision: Union[str, Sequence[str], None] = '30d26f600c50'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return inspector.has_table(table_name)

def _has_index(table_name: str, index_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    idx = inspector.get_indexes(table_name)
    return any(i["name"] == index_name for i in idx)

def _has_foreign_key(table_name: str, fk_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table(table_name):
        return False
    fks = inspector.get_foreign_keys(table_name)
    return any(fk.get("name") == fk_name for fk in fks)

def upgrade() -> None:
    """Upgrade schema."""
    # Create insight_charts table if it doesn't exist
    if not _has_table("insight_charts"):
        op.create_table('insight_charts',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('conversation_id', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=True),
            sa.Column('chart_type', sa.String(), nullable=False),
            sa.Column('content', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['conversation_id'], ['insight_conversations.id'], ),
            sa.PrimaryKeyConstraint('id')
        )
    # Create index if table exists and index doesn't exist
    idx_conversation_id = op.f('ix_insight_charts_conversation_id')
    if _has_table("insight_charts") and not _has_index("insight_charts", idx_conversation_id):
        op.create_index(idx_conversation_id, 'insight_charts', ['conversation_id'], unique=False)

def downgrade() -> None:
    """Downgrade schema."""
    # Drop index if it exists
    idx_conversation_id = op.f('ix_insight_charts_conversation_id')
    if _has_table("insight_charts") and _has_index("insight_charts", idx_conversation_id):
        op.drop_index(idx_conversation_id, table_name='insight_charts')
    # Drop table if it exists
    if _has_table("insight_charts"):
        op.drop_table('insight_charts')
