"""Create document + history tables version 2

Revision ID: ccc8139a04dc
Revises: 85c9c25a5d9e
Create Date: 2025-11-25 15:30:02.582588
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = 'ccc8139a04dc'
down_revision: Union[str, Sequence[str], None] = '85c9c25a5d9e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    # ============================================================
    # 1. CREATE documents_parsed IF NOT EXISTS
    # ============================================================
    if 'documents_parsed' not in inspector.get_table_names():
        op.create_table(
            'documents_parsed',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('session_id', sa.String(), unique=True, index=True),
            sa.Column('markdown_document', sa.Text())
        )
        op.create_index(
            'ix_documents_parsed_id',
            'documents_parsed',
            ['id'],
            unique=False
        )
        op.create_index(
            'ix_documents_parsed_session_id',
            'documents_parsed',
            ['session_id'],
            unique=True
        )

    # ============================================================
    # 2. CREATE history IF NOT EXISTS
    # ============================================================
    if 'history' not in inspector.get_table_names():
        op.create_table(
            'history',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('session_id', sa.String(), index=True),
            sa.Column('message', sa.String()),
            sa.Column('document_id', sa.String(), sa.ForeignKey('documents_parsed.id'))
        )
        op.create_index('ix_history_id', 'history', ['id'])
        op.create_index('ix_history_session_id', 'history', ['session_id'])

        return  # done; table freshly created, no patching needed

    # ============================================================
    # 3. If history exists, PATCH it safely
    # ============================================================
    columns = [col['name'] for col in inspector.get_columns('history')]

    # Add document_id column if missing
    if 'document_id' not in columns:
        op.add_column('history', sa.Column('document_id', sa.String(), nullable=True))

    # Ensure session_id is VARCHAR
    if 'session_id' in columns:
        op.alter_column(
            'history', 'session_id',
            existing_type=sa.TEXT(),
            type_=sa.String(),
            existing_nullable=True
        )

    # Ensure message is VARCHAR
    if 'message' in columns:
        op.alter_column(
            'history', 'message',
            existing_type=sa.TEXT(),
            type_=sa.String(),
            existing_nullable=True
        )

    # Indexes
    existing_indexes = [idx['name'] for idx in inspector.get_indexes('history')]
    if 'ix_history_id' not in existing_indexes:
        op.create_index('ix_history_id', 'history', ['id'])
    if 'ix_history_session_id' not in existing_indexes:
        op.create_index('ix_history_session_id', 'history', ['session_id'])

    # Foreign keys
    fks = [fk['constrained_columns'][0] for fk in inspector.get_foreign_keys('history')]
    if 'document_id' not in fks:
        op.create_foreign_key(
            'fk_history_document',
            'history',
            'documents_parsed',
            ['document_id'],
            ['id']
        )
