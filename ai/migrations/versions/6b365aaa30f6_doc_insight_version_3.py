"""doc_insight_version_3

Revision ID: 6b365aaa30f6
Revises: 60ac9dc6e54f
Create Date: 2025-11-24 16:10:32.937406
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = '6b365aaa30f6'
down_revision: Union[str, Sequence[str], None] = '60ac9dc6e54f'
branch_labels = None
depends_on = None


def upgrade():

    bind = op.get_bind()
    inspector = inspect(bind)

    # ---------- CREATE documents_parsed IF NOT EXISTS ----------
    if 'documents_parsed' not in inspector.get_table_names():
        op.create_table(
            'documents_parsed',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('session_id', sa.String(), nullable=True),
            sa.Column('markdown_document', sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # Ensure indexes exist
    existing_docs_indexes = {
        idx["name"] for idx in inspector.get_indexes("documents_parsed")
    }

    if op.f('ix_documents_parsed_id') not in existing_docs_indexes:
        op.create_index(op.f('ix_documents_parsed_id'),
                        'documents_parsed',
                        ['id'])

    if op.f('ix_documents_parsed_session_id') not in existing_docs_indexes:
        op.create_index(op.f('ix_documents_parsed_session_id'),
                        'documents_parsed',
                        ['session_id'])

    # ---------- UPDATE history TABLE ----------
    history_columns = [col['name'] for col in inspector.get_columns("history")]

    # Ensure session_id column exists
    if "session_id" not in history_columns:
        op.add_column("history", sa.Column("session_id", sa.String(), nullable=True))

    # If session_id was UNIQUE before, drop the constraint
    constraints = inspector.get_unique_constraints("history")
    for uc in constraints:
        if "session_id" in uc.get("column_names", []):
            op.drop_constraint(uc["name"], "history", type_="unique")

    # Ensure message column is Text
    message_col = next(
        (col for col in inspector.get_columns("history") if col["name"] == "message"),
        None
    )
    if message_col and not isinstance(message_col["type"], sa.Text):
        op.alter_column(
            'history', 'message',
            type_=sa.Text(),
            existing_nullable=True
        )

    # ---------- CREATE history INDEXES ----------
    existing_history_indexes = {
        idx["name"] for idx in inspector.get_indexes("history")
    }

    if op.f("ix_history_id") not in existing_history_indexes:
        op.create_index(op.f("ix_history_id"),
                        "history",
                        ["id"])

    # non-unique index on session_id
    if op.f("ix_history_session_id") not in existing_history_indexes:
        op.create_index(op.f("ix_history_session_id"),
                        "history",
                        ["session_id"])


def downgrade():
    pass
