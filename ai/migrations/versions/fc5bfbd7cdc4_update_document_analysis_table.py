"""update_document_analysis_table

Revision ID: fc5bfbd7cdc4
Revises: 24ab4d45b8c8
Create Date: 2025-12-09 10:37:00.688760

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'fc5bfbd7cdc4'
down_revision: Union[str, Sequence[str], None] = '24ab4d45b8c8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None



def upgrade() -> None:
    """Drop columns `date` and `informations_cles` from document_analysis if they exist."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # Get current column names on document_analysis
    cols = {col["name"] for col in inspector.get_columns("document_analysis")}

    if "date" in cols:
        op.drop_column("document_analysis", "date")

    if "informations_cles" in cols:
        op.drop_column("document_analysis", "informations_cles")


def downgrade() -> None:
    """Downgrade schema."""
    pass
