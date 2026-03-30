"""user_id recruiuter

Revision ID: 923be5044e4d
Revises: e5f6g7h8i9j0
Create Date: 2026-03-30 10:40:44.604379

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = "923be5044e4d"
down_revision: Union[str, Sequence[str], None] = "e5f6g7h8i9j0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEFAULT_USER_ID = "e5cd46bd-a29e-4d09-b348-ca949556da36"


def _has_table(table_name: str) -> bool:
    return inspect(op.get_bind()).has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    insp = inspect(op.get_bind())
    if not insp.has_table(table_name):
        return False
    return any(c["name"] == column_name for c in insp.get_columns(table_name))


def _has_index(table_name: str, index_name: str) -> bool:
    insp = inspect(op.get_bind())
    if not insp.has_table(table_name):
        return False
    return any(i["name"] == index_name for i in insp.get_indexes(table_name))


def _add_and_backfill_user_id(table_name: str) -> None:
    if not _has_table(table_name):
        return

    # 1) add as nullable first (safe for non-empty tables)
    if not _has_column(table_name, "user_id"):
        op.add_column(table_name, sa.Column("user_id", sa.String(), nullable=True))

    # 2) backfill existing rows
    op.execute(
        sa.text(f"""
            UPDATE {table_name}
            SET user_id = :default_user_id
            WHERE user_id IS NULL
        """).bindparams(default_user_id=DEFAULT_USER_ID)
    )

    # 3) enforce NOT NULL
    with op.batch_alter_table(table_name) as batch_op:
        batch_op.alter_column("user_id", existing_type=sa.String(), nullable=False)

    # 4) index
    index_name = f"ix_{table_name}_user_id"
    if not _has_index(table_name, index_name):
        op.create_index(op.f(index_name), table_name, ["user_id"], unique=False)


def upgrade() -> None:
    """Upgrade schema."""
    _add_and_backfill_user_id("cvs")
    _add_and_backfill_user_id("job_descriptions")
    _add_and_backfill_user_id("matches")


def downgrade() -> None:
    """Downgrade schema."""
    for table_name in ("matches", "job_descriptions", "cvs"):
        if not _has_table(table_name):
            continue

        index_name = f"ix_{table_name}_user_id"
        if _has_index(table_name, index_name):
            op.drop_index(op.f(index_name), table_name=table_name)

        if _has_column(table_name, "user_id"):
            with op.batch_alter_table(table_name) as batch_op:
                batch_op.drop_column("user_id")