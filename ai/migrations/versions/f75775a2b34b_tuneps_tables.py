"""tuneps tables

Revision ID: f75775a2b34b
Revises: 6a5c12266ec6
Create Date: 2026-01-27 10:03:02.832282

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'f75775a2b34b'
down_revision: Union[str, Sequence[str], None] = '6a5c12266ec6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def table_exists(table_name: str) -> bool:
    """Check if a table exists."""
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    """Upgrade schema."""
    
    # Enable UUID extension just in case, though we use String for IDs in these tables
    op.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";')

    # 1. tuneps_tenders
    if not table_exists('tuneps_tenders'):
        op.create_table(
            'tuneps_tenders',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('reference', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('organization', sa.String(), nullable=True),
            sa.Column('category', sa.String(), nullable=True),
            sa.Column('subcategory', sa.String(), nullable=True),
            sa.Column('publication_date', sa.DateTime(), nullable=True),
            sa.Column('deadline', sa.DateTime(), nullable=True),
            sa.Column('opening_date', sa.DateTime(), nullable=True),
            sa.Column('submission_start_date', sa.DateTime(), nullable=True),
            sa.Column('currency', sa.String(), server_default='TND'),
            sa.Column('documents_required', sa.Text(), nullable=True),
            sa.Column('url', sa.String(), nullable=True),
            sa.Column('raw_content', sa.Text(), nullable=True),
            
            sa.Column('region', sa.String(), nullable=True),
            
            # New profile matching fields
            sa.Column('mode_passation', sa.String(), nullable=True),
            sa.Column('source_financement', sa.String(), nullable=True),
            sa.Column('nature_prix', sa.String(), nullable=True),
            sa.Column('marche_cadre', sa.Boolean(), nullable=True),
            sa.Column('possibilite_groupement', sa.Boolean(), nullable=True),
            sa.Column('duree_validite', sa.Integer(), nullable=True),
            sa.Column('methodologie_evaluation', sa.String(), nullable=True),
            sa.Column('prix_cahier_charges', sa.Float(), nullable=True),
            sa.Column('type_cautionnement', sa.String(), nullable=True),
            sa.Column('responsable', sa.String(), nullable=True),
            sa.Column('adresse_reception', sa.String(), nullable=True),
            sa.Column('classification_produit', sa.String(), nullable=True),
            sa.Column('total_cautionnement', sa.Float(), nullable=True),
            sa.Column('total_cautionnement_currency', sa.String(), server_default='TND'),
            sa.Column('nombre_lots', sa.Integer(), nullable=True),
            sa.Column('status', sa.String(), server_default='active'),
            sa.Column('indexed', sa.Boolean(), server_default='false'),
            sa.Column('created_at', sa.DateTime(), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(), server_default=sa.func.now(), onupdate=sa.func.now()),
        )
        op.create_index(op.f('ix_tuneps_tenders_reference'), 'tuneps_tenders', ['reference'], unique=True)
        op.create_index(op.f('ix_tuneps_tenders_organization'), 'tuneps_tenders', ['organization'])
        op.create_index(op.f('ix_tuneps_tenders_category'), 'tuneps_tenders', ['category'])
        op.create_index(op.f('ix_tuneps_tenders_publication_date'), 'tuneps_tenders', ['publication_date'])
        op.create_index(op.f('ix_tuneps_tenders_deadline'), 'tuneps_tenders', ['deadline'])

    # 2. tuneps_tender_lots
    if not table_exists('tuneps_tender_lots'):
        op.create_table(
            'tuneps_tender_lots',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('tender_reference', sa.String(), nullable=False),
            sa.Column('lot_number', sa.Integer(), nullable=True),
            sa.Column('objet', sa.Text(), nullable=True),
            sa.Column('type_evaluation', sa.String(), nullable=True),
            sa.Column('type_cautionnement', sa.String(), nullable=True),
            sa.Column('cautionnement_amount', sa.Float(), nullable=True),
            sa.Column('cautionnement_currency', sa.String(), server_default='TND'),
            sa.Column('created_at', sa.DateTime(), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(), server_default=sa.func.now(), onupdate=sa.func.now()),
        )
        op.create_index(op.f('ix_tuneps_tender_lots_tender_reference'), 'tuneps_tender_lots', ['tender_reference'])

    # 3. tuneps_tender_documents
    if not table_exists('tuneps_tender_documents'):
        op.create_table(
            'tuneps_tender_documents',
            sa.Column('id', sa.String(), primary_key=True),
            sa.Column('tender_reference', sa.String(), nullable=False),
            sa.Column('document_name', sa.String(), nullable=False),
            sa.Column('document_type', sa.String(), nullable=True),
            sa.Column('document_url', sa.String(), nullable=True),
            sa.Column('minio_path', sa.String(), nullable=True),
            sa.Column('file_size', sa.Integer(), nullable=True),
            sa.Column('indexed', sa.Boolean(), server_default='false'),
            sa.Column('created_at', sa.DateTime(), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(), server_default=sa.func.now(), onupdate=sa.func.now()),
        )
        op.create_index(op.f('ix_tuneps_tender_documents_tender_reference'), 'tuneps_tender_documents', ['tender_reference'])

    # 4. tuneps_scraping_logs
    if not table_exists('tuneps_scraping_logs'):
        op.create_table(
            'tuneps_scraping_logs',
            sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column('started_at', sa.DateTime(), server_default=sa.func.now()),
            sa.Column('completed_at', sa.DateTime(), nullable=True),
            sa.Column('status', sa.String(), server_default='running'),
            sa.Column('pages_scraped', sa.Integer(), server_default='0'),
            sa.Column('tenders_found', sa.Integer(), server_default='0'),
            sa.Column('tenders_new', sa.Integer(), server_default='0'),
            sa.Column('tenders_updated', sa.Integer(), server_default='0'),
            sa.Column('error_message', sa.Text(), nullable=True),
        )

    # 5. tuneps_history
    if not table_exists('tuneps_history'):
        op.create_table(
            'tuneps_history',
            sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column('session_id', sa.Text(), nullable=True),
            sa.Column('message', sa.Text(), nullable=True),
        )
        op.create_index(op.f('ix_tuneps_history_id'), 'tuneps_history', ['id'])
        op.create_index(op.f('ix_tuneps_history_session_id'), 'tuneps_history', ['session_id'])


def downgrade() -> None:
    """Downgrade schema."""
    if table_exists('tuneps_history'):
        op.drop_table('tuneps_history')
        
    if table_exists('tuneps_scraping_logs'):
        op.drop_table('tuneps_scraping_logs')
        
    if table_exists('tuneps_tender_documents'):
        op.drop_table('tuneps_tender_documents')
        
    if table_exists('tuneps_tender_lots'):
        op.drop_table('tuneps_tender_lots')
        
    if table_exists('tuneps_tenders'):
        op.drop_table('tuneps_tenders')
