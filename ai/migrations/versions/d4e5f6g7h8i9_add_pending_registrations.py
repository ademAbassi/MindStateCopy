"""add pending_registrations table for SaaS signup tracking

Revision ID: d4e5f6g7h8i9
Revises: m001_merge_all
Create Date: 2026-03-23
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'd4e5f6g7h8i9'
down_revision: Union[str, Sequence[str], None] = 'm001_merge_all'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    if not _has_table('pending_registrations'):
        op.create_table(
            'pending_registrations',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('first_name', sa.String(), nullable=False),
            sa.Column('last_name', sa.String(), nullable=False),
            sa.Column('email', sa.String(), nullable=False),
            sa.Column('company', sa.String(), nullable=True),
            sa.Column('plan', sa.String(), nullable=False, server_default='starter'),
            sa.Column('amount', sa.String(), nullable=False, server_default='79'),
            sa.Column('payment_method', sa.String(), nullable=True),
            sa.Column('status', sa.String(), nullable=False, server_default='pending'),
            sa.Column('keycloak_user_id', sa.String(), nullable=True),
            sa.Column('activated_at', sa.DateTime(), nullable=True),
            sa.Column('notes', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('email'),
        )
        op.create_index('ix_pending_registrations_email', 'pending_registrations', ['email'])
        op.create_index('ix_pending_registrations_status', 'pending_registrations', ['status'])


def downgrade() -> None:
    op.drop_table('pending_registrations')
