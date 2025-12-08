"""add fiscal tables

Revision ID: 24ab4d45b8c8
Revises: a5ebc9c6f924
Create Date: 2025-12-06 00:30:51.527289

"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa



# revision identifiers, used by Alembic.
revision: str = '24ab4d45b8c8'
down_revision: Union[str, Sequence[str], None] = 'a5ebc9c6f924'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = inspect(bind)

    existing_tables = set(insp.get_table_names())

    # ---- documents ---------------------------------------------------------
    if 'documents' not in existing_tables:
        op.create_table(
            'documents',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('file_path', sa.String(), nullable=False),
            sa.Column('raw_text', sa.Text(), nullable=False),
            sa.Column('status', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # refresh tables list in case we just created it
    existing_tables = set(insp.get_table_names())

    # ---- document_analysis -------------------------------------------------
    if 'document_analysis' not in existing_tables:
        op.create_table(
            'document_analysis',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=True),
            sa.Column('type_document', sa.String(), nullable=True),
            sa.Column('auteur', sa.String(), nullable=True),
            sa.Column('date', sa.String(), nullable=True),
            sa.Column('informations_cles', sa.Text(), nullable=True),
            sa.Column('resume', sa.Text(), nullable=True),
            sa.Column('service_concerne', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    # ---- fiscal_achats -----------------------------------------------------
    if 'fiscal_achats' not in existing_tables:
        op.create_table(
            'fiscal_achats',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('facture', sa.String(), nullable=True),
            sa.Column('date', sa.Date(), nullable=True),
            sa.Column('fournisseur', sa.String(), nullable=True),
            sa.Column('nif_fournisseur', sa.String(), nullable=True),
            sa.Column('ht', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ttc', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('mode', sa.String(), nullable=True),
            sa.Column('year_month', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    # indexes: guard them too
    existing_indexes = {ix["name"] for ix in insp.get_indexes("fiscal_achats")} \
        if "fiscal_achats" in existing_tables else set()

    if 'ix_fiscal_achats_document_id' not in existing_indexes:
        op.create_index('ix_fiscal_achats_document_id', 'fiscal_achats', ['document_id'], unique=False)
    if 'ix_fiscal_achats_year_month' not in existing_indexes:
        op.create_index('ix_fiscal_achats_year_month', 'fiscal_achats', ['year_month'], unique=False)

    # ---- fiscal_cross_mensuel ---------------------------------------------
    if 'fiscal_cross_mensuel' not in existing_tables:
        op.create_table(
            'fiscal_cross_mensuel',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('client', sa.String(), nullable=True),
            sa.Column('fournisseur', sa.String(), nullable=True),
            sa.Column('year_month', sa.String(), nullable=True),
            sa.Column('ht_vente_mois', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_collectee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('factures_ventes', sa.Text(), nullable=True),
            sa.Column('ht_achat_mois', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('factures_achats', sa.Text(), nullable=True),
            sa.Column('statut', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    existing_indexes = {ix["name"] for ix in insp.get_indexes("fiscal_cross_mensuel")} \
        if "fiscal_cross_mensuel" in existing_tables else set()

    if 'ix_fiscal_cross_mensuel_document_id' not in existing_indexes:
        op.create_index('ix_fiscal_cross_mensuel_document_id', 'fiscal_cross_mensuel', ['document_id'], unique=False)
    if 'ix_fiscal_cross_mensuel_year_month' not in existing_indexes:
        op.create_index('ix_fiscal_cross_mensuel_year_month', 'fiscal_cross_mensuel', ['year_month'], unique=False)

    # ---- fiscal_is_annuel --------------------------------------------------
    if 'fiscal_is_annuel' not in existing_tables:
        op.create_table(
            'fiscal_is_annuel',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('annee', sa.Integer(), nullable=False),
            sa.Column('ht_vente_declaree', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ht_vente_verifiee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ht_achat_declaree', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('rnc', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('reintegrations', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('deductions', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('rfi', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('taux_is', sa.Numeric(precision=5, scale=3), nullable=True),
            sa.Column('is_calcule', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('is_declare', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ecart_is', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('is_du', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('penalites', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('majoration', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('total_a_payer', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    existing_indexes = {ix["name"] for ix in insp.get_indexes("fiscal_is_annuel")} \
        if "fiscal_is_annuel" in existing_tables else set()

    if 'ix_fiscal_is_annuel_annee' not in existing_indexes:
        op.create_index('ix_fiscal_is_annuel_annee', 'fiscal_is_annuel', ['annee'], unique=False)
    if 'ix_fiscal_is_annuel_document_id' not in existing_indexes:
        op.create_index('ix_fiscal_is_annuel_document_id', 'fiscal_is_annuel', ['document_id'], unique=False)

    # ---- fiscal_is_mensuel -------------------------------------------------
    if 'fiscal_is_mensuel' not in existing_tables:
        op.create_table(
            'fiscal_is_mensuel',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('year_month', sa.String(), nullable=False),
            sa.Column('ht_vente_declaree', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ht_vente_verifiee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_collectee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_collectee_verifiee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_calculee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ecart', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ht_achat_declaree', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_deductible', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_deductible_verifiee', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva_due', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    existing_indexes = {ix["name"] for ix in insp.get_indexes("fiscal_is_mensuel")} \
        if "fiscal_is_mensuel" in existing_tables else set()

    if 'ix_fiscal_is_mensuel_document_id' not in existing_indexes:
        op.create_index('ix_fiscal_is_mensuel_document_id', 'fiscal_is_mensuel', ['document_id'], unique=False)
    if 'ix_fiscal_is_mensuel_year_month' not in existing_indexes:
        op.create_index('ix_fiscal_is_mensuel_year_month', 'fiscal_is_mensuel', ['year_month'], unique=False)

    # ---- fiscal_ventes -----------------------------------------------------
    if 'fiscal_ventes' not in existing_tables:
        op.create_table(
            'fiscal_ventes',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('document_id', sa.Integer(), nullable=False),
            sa.Column('facture', sa.String(), nullable=True),
            sa.Column('date', sa.Date(), nullable=True),
            sa.Column('client', sa.String(), nullable=True),
            sa.Column('nif', sa.String(), nullable=True),
            sa.Column('ht', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('tva', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('ttc', sa.Numeric(precision=18, scale=3), nullable=True),
            sa.Column('year_month', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(['document_id'], ['documents.id']),
            sa.PrimaryKeyConstraint('id')
        )

    existing_indexes = {ix["name"] for ix in insp.get_indexes("fiscal_ventes")} \
        if "fiscal_ventes" in existing_tables else set()

    if 'ix_fiscal_ventes_document_id' not in existing_indexes:
        op.create_index('ix_fiscal_ventes_document_id', 'fiscal_ventes', ['document_id'], unique=False)
    if 'ix_fiscal_ventes_year_month' not in existing_indexes:
        op.create_index('ix_fiscal_ventes_year_month', 'fiscal_ventes', ['year_month'], unique=False)

def downgrade() -> None:
    """Downgrade schema."""
    # ### commands auto generated by Alembic - please adjust! ###
    # op.drop_index(op.f('ix_fiscal_ventes_year_month'), table_name='fiscal_ventes')
    # op.drop_index(op.f('ix_fiscal_ventes_document_id'), table_name='fiscal_ventes')
    # op.drop_table('fiscal_ventes')
    # op.drop_index(op.f('ix_fiscal_is_mensuel_year_month'), table_name='fiscal_is_mensuel')
    # op.drop_index(op.f('ix_fiscal_is_mensuel_document_id'), table_name='fiscal_is_mensuel')
    # op.drop_table('fiscal_is_mensuel')
    # op.drop_index(op.f('ix_fiscal_is_annuel_document_id'), table_name='fiscal_is_annuel')
    # op.drop_index(op.f('ix_fiscal_is_annuel_annee'), table_name='fiscal_is_annuel')
    # op.drop_table('fiscal_is_annuel')
    # op.drop_index(op.f('ix_fiscal_cross_mensuel_year_month'), table_name='fiscal_cross_mensuel')
    # op.drop_index(op.f('ix_fiscal_cross_mensuel_document_id'), table_name='fiscal_cross_mensuel')
    # op.drop_table('fiscal_cross_mensuel')
    # op.drop_index(op.f('ix_fiscal_achats_year_month'), table_name='fiscal_achats')
    # op.drop_index(op.f('ix_fiscal_achats_document_id'), table_name='fiscal_achats')
    # op.drop_table('fiscal_achats')
    # op.drop_table('document_analysis')
    # op.drop_table('documents')
    # ### end Alembic commands ###
    pass
