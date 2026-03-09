"""new TABLES: tuneps data

Revision ID: 9ba0404344bc
Revises: 8130277b1ccd
Create Date: 2026-03-04 13:17:47.720004

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '9ba0404344bc'
down_revision: Union[str, Sequence[str], None] = '8130277b1ccd'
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


def upgrade() -> None:
    """Upgrade schema."""

    # -------------------------------------------------
    # raw_tenders (parent table — must be created first)
    # -------------------------------------------------
    if not _has_table("raw_tenders"):
        op.create_table('raw_tenders',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('tender_number', sa.String(), nullable=False),
            sa.Column('raw_json', sa.JSON(), nullable=True),
            sa.Column('detail_json', sa.JSON(), nullable=True),
            sa.Column('raw_html', sa.Text(), nullable=True),
            sa.Column('detail_html', sa.Text(), nullable=True),
            sa.Column('source_url', sa.String(), nullable=True),
            sa.Column('scraped_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('is_normalized', sa.Boolean(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    if _has_table("raw_tenders") and not _has_index("raw_tenders", "ix_raw_tenders_tender_number"):
        op.create_index(op.f('ix_raw_tenders_tender_number'), 'raw_tenders', ['tender_number'], unique=True)

    # -------------------------------------------------
    # normalized_tenders (child table — FK to raw_tenders)
    # -------------------------------------------------
    if not _has_table("normalized_tenders"):
        op.create_table('normalized_tenders',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('raw_tender_id', sa.Integer(), nullable=False),
            sa.Column('tender_number', sa.String(), nullable=False),
            sa.Column('buyer', sa.String(), nullable=True),
            sa.Column('publication_date', sa.Date(), nullable=True),
            sa.Column('subject', sa.Text(), nullable=True),
            sa.Column('submission_deadline', sa.DateTime(timezone=True), nullable=True),
            sa.Column('category', sa.String(), nullable=True),
            sa.Column('sector', sa.String(), nullable=True),
            sa.Column('region', sa.String(), nullable=True),
            sa.Column('estimated_budget', sa.Float(), nullable=True),
            sa.Column('keywords', sa.JSON(), nullable=True),
            sa.Column('summary_fr', sa.Text(), nullable=True),
            sa.Column('summary_ar', sa.Text(), nullable=True),
            sa.Column('language', sa.String(), nullable=True),
            sa.Column('detail_fields', sa.JSON(), nullable=True),
            sa.Column('normalized_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('llm_model', sa.String(), nullable=True),
            sa.ForeignKeyConstraint(['raw_tender_id'], ['raw_tenders.id'], ),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('raw_tender_id')
        )

    if _has_table("normalized_tenders") and not _has_index("normalized_tenders", "ix_normalized_tenders_tender_number"):
        op.create_index(op.f('ix_normalized_tenders_tender_number'), 'normalized_tenders', ['tender_number'], unique=True)


def downgrade() -> None:
    """Downgrade schema."""

    # Drop child table first (FK dependency)
    if _has_table("normalized_tenders") and _has_index("normalized_tenders", "ix_normalized_tenders_tender_number"):
        op.drop_index(op.f('ix_normalized_tenders_tender_number'), table_name='normalized_tenders')

    if _has_table("normalized_tenders"):
        op.drop_table('normalized_tenders')

    # Then drop parent table
    if _has_table("raw_tenders") and _has_index("raw_tenders", "ix_raw_tenders_tender_number"):
        op.drop_index(op.f('ix_raw_tenders_tender_number'), table_name='raw_tenders')

    if _has_table("raw_tenders"):
        op.drop_table('raw_tenders')