"""add_UI_mensuel_and_Annuel_Tables

Revision ID: 4191aa939fd7
Revises: 4cbfc75fd358
Create Date: 2025-12-23 13:50:45.676126

"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import inspect
import sqlalchemy as sa



# revision identifiers, used by Alembic.
revision: str = '4191aa939fd7'
down_revision: Union[str, Sequence[str], None] = '4cbfc75fd358'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    
    # fiscal_is_mensuel
    
    if "fiscal_is_mensuel" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("fiscal_is_mensuel")]

        if "iu" not in columns:
            op.add_column(
                "fiscal_is_mensuel",
                sa.Column("iu", sa.String(), nullable=True, index=True),
            )

        if "company_name" not in columns:
            op.add_column(
                "fiscal_is_mensuel",
                sa.Column("company_name", sa.String(), nullable=True),
            )


    # fiscal_is_annuel
  
    if "fiscal_is_annuel" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("fiscal_is_annuel")]

        if "iu" not in columns:
            op.add_column(
                "fiscal_is_annuel",
                sa.Column("iu", sa.String(), nullable=True, index=True),
            )

        if "company_name" not in columns:
            op.add_column(
                "fiscal_is_annuel",
                sa.Column("company_name", sa.String(), nullable=True),
            )


def downgrade() -> None:
    """Downgrade schema."""
    pass
