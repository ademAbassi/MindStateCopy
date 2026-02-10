"""users costs and requests limit

Revision ID: c5320ae827b3
Revises: 1dc57dde02e5
Create Date: 2026-02-10 14:19:08.945097

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c5320ae827b3'
down_revision: Union[str, Sequence[str], None] = '1dc57dde02e5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Change costs from INTEGER to DOUBLE PRECISION
    op.alter_column(
        "users",
        "costs",
        existing_type=sa.Integer(),
        type_=sa.Float(precision=53),  # double precision
        postgresql_using="costs::double precision",
        nullable=False,
    )

    # Add new columns
    op.add_column(
        "users",
        sa.Column("costs_limit", sa.Float(precision=53), nullable=True),
    )

    op.add_column(
        "users",
        sa.Column("requests_limit", sa.Integer(), nullable=True),
    )


def downgrade() -> None:
    # Remove added columns
    op.drop_column("users", "requests_limit")
    op.drop_column("users", "costs_limit")

    # Revert costs back to INTEGER
    op.alter_column(
        "users",
        "costs",
        existing_type=sa.Float(precision=53),
        type_=sa.Integer(),
        postgresql_using="costs::integer",
        nullable=False,
    )
