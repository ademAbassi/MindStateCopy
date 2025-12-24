"""update table

Revision ID: fd8390248d87
Revises: a6448e7abe9d
Create Date: 2025-12-17 16:24:41.507157

"""
from sqlalchemy import inspect
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'fd8390248d87'
down_revision: Union[str, Sequence[str], None] = 'a6448e7abe9d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    
    ventes_columns = [c["name"] for c in inspector.get_columns("fiscal_ventes")]

    if "nif" in ventes_columns and "ui" not in ventes_columns:
        op.alter_column(
            "fiscal_ventes",
            "nif",
            new_column_name="ui",
            existing_type=sa.String(),
            existing_nullable=True,
        )

    
    achats_columns = [c["name"] for c in inspector.get_columns("fiscal_achats")]
    if "nif_fournisseur" in achats_columns and "ui_fournisseur" not in achats_columns:
        op.alter_column(
            "fiscal_achats",
            "nif_fournisseur",
            new_column_name="ui_fournisseur",
            existing_type=sa.String(),
            existing_nullable=True,
        )
        
    
    

def downgrade() -> None:
    """Downgrade schema."""
    pass
