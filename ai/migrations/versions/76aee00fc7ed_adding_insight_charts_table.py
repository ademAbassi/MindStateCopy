"""adding insight_charts table
Revision ID: 76aee00fc7ed
Revises: 89fd6c29b94a
Create Date: 2026-02-09 11:25:46.276191
"""

from typing import Sequence, Union

from alembic import op

import sqlalchemy as sa

from sqlalchemy.dialects import postgresql

from sqlalchemy import inspect

# revision identifiers, used by Alembic.

revision: str = '76aee00fc7ed'

down_revision: Union[str, Sequence[str], None] = '89fd6c29b94a'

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


def _has_foreign_key(table_name: str, fk_column: str, ref_table: str) -> bool:

    bind = op.get_bind()

    inspector = inspect(bind)

    if not inspector.has_table(table_name):

        return False

    foreign_keys = inspector.get_foreign_keys(table_name)

    return any(

        fk_column in fk.get('constrained_columns', []) and

        fk.get('referred_table') == ref_table

        for fk in foreign_keys

    )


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

    else:

        # If table exists but foreign key doesn't, add it

        if not _has_foreign_key("insight_charts", "conversation_id", "insight_conversations"):

            op.create_foreign_key(

                'insight_charts_conversation_id_fkey',

                'insight_charts',

                'insight_conversations',

                ['conversation_id'],

                ['id']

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

    # Drop table if it exists (foreign key will be dropped automatically)

    if _has_table("insight_charts"):

        op.drop_table('insight_charts')
