"""add agent_team_runs and agent_team_run_steps tables

Revision ID: 6a7b8c9d0e1f
Revises: 5e6f7a8b9c0d
Create Date: 2026-05-12
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = '6a7b8c9d0e1f'
down_revision: Union[str, Sequence[str], None] = '5e6f7a8b9c0d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(table_name: str) -> bool:
    bind = op.get_bind()
    inspector = inspect(bind)
    return table_name in inspector.get_table_names()


def upgrade() -> None:
    if not _has_table('agent_team_runs'):
        op.create_table(
            'agent_team_runs',
            sa.Column('id', sa.String(), nullable=False),
            sa.Column('team_id', sa.Integer(), nullable=False),
            sa.Column('conversation_id', sa.String(), nullable=True),
            sa.Column('user_id', sa.String(), nullable=False),
            sa.Column('user_message', sa.Text(), nullable=True),
            sa.Column('status', sa.String(), nullable=False, server_default='running'),
            sa.Column('error', sa.Text(), nullable=True),
            sa.Column('total_input_tokens', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('total_output_tokens', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('total_cost_usd', sa.Float(), nullable=False, server_default='0.0'),
            sa.Column('started_at', sa.DateTime(), nullable=True),
            sa.Column('finished_at', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.ForeignKeyConstraint(['team_id'], ['agent_teams.id'], ondelete='CASCADE'),
        )
        op.create_index('ix_agent_team_runs_team_id', 'agent_team_runs', ['team_id'])
        op.create_index('ix_agent_team_runs_conversation_id', 'agent_team_runs', ['conversation_id'])
        op.create_index('ix_agent_team_runs_user_id', 'agent_team_runs', ['user_id'])

    if not _has_table('agent_team_run_steps'):
        op.create_table(
            'agent_team_run_steps',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('run_id', sa.String(), nullable=False),
            sa.Column('member_id', sa.Integer(), nullable=True),
            sa.Column('agent_id', sa.Integer(), nullable=True),
            sa.Column('agent_name', sa.String(), nullable=True),
            sa.Column('role', sa.String(), nullable=True),
            sa.Column('execution_order', sa.Integer(), nullable=True),
            sa.Column('status', sa.String(), nullable=False, server_default='pending'),
            sa.Column('input', sa.Text(), nullable=True),
            sa.Column('output', sa.Text(), nullable=True),
            sa.Column('error', sa.Text(), nullable=True),
            sa.Column('input_tokens', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('output_tokens', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('latency_ms', sa.Integer(), nullable=True),
            sa.Column('started_at', sa.DateTime(), nullable=True),
            sa.Column('finished_at', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id'),
            sa.ForeignKeyConstraint(['run_id'], ['agent_team_runs.id'], ondelete='CASCADE'),
        )
        op.create_index('ix_agent_team_run_steps_run_id', 'agent_team_run_steps', ['run_id'])


def downgrade() -> None:
    op.drop_table('agent_team_run_steps')
    op.drop_table('agent_team_runs')
