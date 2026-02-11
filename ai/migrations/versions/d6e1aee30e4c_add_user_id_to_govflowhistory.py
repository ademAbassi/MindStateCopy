"""add user_id to govflowHistory

Revision ID: d6e1aee30e4c
Revises: 4bd87a319ed4
Create Date: 2026-02-05 16:24:37.402474

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd6e1aee30e4c'
down_revision: Union[str, Sequence[str], None] = '4bd87a319ed4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def column_exists(bind, table_name: str, column_name: str) -> bool:
    inspector = sa.inspect(bind)
    return column_name in [c["name"] for c in inspector.get_columns(table_name)]


def index_exists(bind, table_name: str, index_name: str) -> bool:
    inspector = sa.inspect(bind)
    return index_name in [i["name"] for i in inspector.get_indexes(table_name)]


def upgrade() -> None:
    bind = op.get_bind()
    table_name = "govflow_history"
    column_name = "user_id"
    index_name = "ix_govflow_history_user_id"

    # Add column only if it does not exist
    if not column_exists(bind, table_name, column_name):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table(table_name) as batch_op:
                batch_op.add_column(
                    sa.Column(column_name, sa.String(255), nullable=True)
                )
        else:
            op.add_column(
                table_name,
                sa.Column(column_name, sa.String(255), nullable=True),
            )

    # Create index only if it does not exist
    if not index_exists(bind, table_name, index_name):
        op.create_index(index_name, table_name, [column_name])


def downgrade() -> None:
    bind = op.get_bind()
    table_name = "govflow_history"
    column_name = "user_id"
    index_name = "ix_govflow_history_user_id"

    # Drop index if exists
    if index_exists(bind, table_name, index_name):
        op.drop_index(index_name, table_name=table_name)

    # Drop column if exists
    if column_exists(bind, table_name, column_name):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table(table_name) as batch_op:
                batch_op.drop_column(column_name)
        else:
            op.drop_column(table_name, column_name)