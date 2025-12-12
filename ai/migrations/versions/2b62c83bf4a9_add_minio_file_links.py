"""add minio_file_links

Revision ID: 2b62c83bf4a9
Revises: fc5bfbd7cdc4
Create Date: 2025-12-12 13:34:40.698186

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '2b62c83bf4a9'
down_revision: Union[str, Sequence[str], None] = 'fc5bfbd7cdc4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = inspect(bind)

    # Récupérer les tables existantes dans la base de données
    existing_tables = set(insp.get_table_names())
    
    if 'minio_file_links' not in existing_tables:
        op.create_table(
            'minio_file_links',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('file_type', sa.String(), nullable=False),
            sa.Column('minio_url', sa.String(), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    # Optionnel : création d'index si nécessaire
    existing_indexes = {ix["name"] for ix in insp.get_indexes("minio_file_links")} \
        if "minio_file_links" in existing_tables else set()

    if 'ix_minio_file_links_document_id' not in existing_indexes:
        op.create_index('ix_minio_file_links_document_id', 'minio_file_links', ['document_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    pass
