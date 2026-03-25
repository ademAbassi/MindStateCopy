"""add agent_teams, agent_team_members, agent_team_connections tables

Revision ID: c3d4e5f6g7h8
Revises: 3b15b67ad393
Create Date: 2026-03-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'c3d4e5f6g7h8'
down_revision: Union[str, Sequence[str], None] = '3b15b67ad393'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    if not _has_table('agent_teams'):
        op.create_table(
            'agent_teams',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('workspace_id', sa.String(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index('ix_agent_teams_user_id', 'agent_teams', ['user_id'])

    if not _has_table('agent_team_members'):
        op.create_table(
            'agent_team_members',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('team_id', sa.Integer(), nullable=False),
            sa.Column('agent_id', sa.Integer(), nullable=False),
            sa.Column('position_x', sa.Float(), server_default='0.0', nullable=True),
            sa.Column('position_y', sa.Float(), server_default='0.0', nullable=True),
            sa.Column('role', sa.String(), nullable=True),
            sa.Column('execution_order', sa.Integer(), server_default='0', nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.ForeignKeyConstraint(['team_id'], ['agent_teams.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['agent_id'], ['agents.id'], ondelete='CASCADE'),
        )
        op.create_index('ix_agent_team_members_team_id', 'agent_team_members', ['team_id'])

    if not _has_table('agent_team_connections'):
        op.create_table(
            'agent_team_connections',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('team_id', sa.Integer(), nullable=False),
            sa.Column('from_member_id', sa.Integer(), nullable=False),
            sa.Column('to_member_id', sa.Integer(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.ForeignKeyConstraint(['team_id'], ['agent_teams.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['from_member_id'], ['agent_team_members.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['to_member_id'], ['agent_team_members.id'], ondelete='CASCADE'),
        )
        op.create_index('ix_agent_team_connections_team_id', 'agent_team_connections', ['team_id'])


def downgrade() -> None:
    op.drop_table('agent_team_connections')
    op.drop_table('agent_team_members')
    op.drop_table('agent_teams')
