"""rename table

Revision ID: 17f0a49f3cff
Revises: fd8390248d87
Create Date: 2025-12-17 22:32:31.973505

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '17f0a49f3cff'
down_revision: Union[str, Sequence[str], None] = 'fd8390248d87'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    achats_columns = [c["name"] for c in inspector.get_columns("fiscal_achats")]
    if "ui_fournisseur" in achats_columns and "iu" not in achats_columns:
        op.alter_column(
            "fiscal_achats",
            "ui_fournisseur",
            new_column_name="iu",
            existing_type=sa.String(),
            existing_nullable=True,
        )
    

   


def downgrade() -> None:
    """Downgrade schema."""
    pass
