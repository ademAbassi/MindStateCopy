"""add email_contacts table

Revision ID: b2c3d4e5f6g7
Revises: a1b2c3d4e5f6
Create Date: 2026-03-22
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'b2c3d4e5f6g7'
down_revision: Union[str, Sequence[str], None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if 'email_contacts' not in inspector.get_table_names():
        op.create_table(
            'email_contacts',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('name', sa.String(), nullable=True),
            sa.Column('email', sa.String(), nullable=False),
            sa.Column('company', sa.String(), nullable=True),
            sa.Column('label', sa.String(), nullable=True),
            sa.Column('usage_count', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('last_used_at', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('user_id', 'email', name='uq_user_email_contact'),
        )
    indexes = {idx['name'] for idx in inspector.get_indexes('email_contacts')}
    if 'ix_email_contacts_user_id' not in indexes:
        op.create_index('ix_email_contacts_user_id', 'email_contacts', ['user_id'])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if 'email_contacts' in inspector.get_table_names():
        indexes = {idx['name'] for idx in inspector.get_indexes('email_contacts')}
        if 'ix_email_contacts_user_id' in indexes:
            op.drop_index('ix_email_contacts_user_id', table_name='email_contacts')
        op.drop_table('email_contacts')
