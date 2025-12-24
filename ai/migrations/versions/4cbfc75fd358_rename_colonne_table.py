"""rename Colonne table

Revision ID: 4cbfc75fd358
Revises: 17f0a49f3cff
Create Date: 2025-12-18 01:36:51.704286

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

# revision identifiers, used by Alembic.
revision: str = '4cbfc75fd358'
down_revision: Union[str, Sequence[str], None] = '17f0a49f3cff'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    ventes_columns = [c["name"] for c in inspector.get_columns("fiscal_ventes")]
        
    if "ui" in ventes_columns and "iu" not in ventes_columns:
        op.alter_column(
            "fiscal_ventes",
            "ui",
            new_column_name="iu",
            existing_type=sa.String(),
            existing_nullable=True,
        )


def downgrade() -> None:
    """Downgrade schema."""
    pass
