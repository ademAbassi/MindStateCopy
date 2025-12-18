"""add iu to minio_file_links and create company_iu

Revision ID: a6448e7abe9d
Revises: 2b62c83bf4a9
Create Date: 2025-12-17 15:22:10.768921

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


# revision identifiers, used by Alembic.
revision: str = 'a6448e7abe9d'
down_revision: Union[str, Sequence[str], None] = '2b62c83bf4a9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None





def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    
   
    
    #  Add 'iu' column to minio_file_links if not exists
    
    columns = [col["name"] for col in inspector.get_columns("minio_file_links")]

    if "iu" not in columns:
        op.add_column(
            "minio_file_links",
            sa.Column("iu", sa.String(), nullable=True)
        )

  
    tables = inspector.get_table_names()

    if "company_iu" not in tables:
        op.create_table(
            "company_iu",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("company_name", sa.String(), nullable=False),
            sa.Column("iu", sa.String(), nullable=False, unique=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
        )


def downgrade() -> None:
    """Downgrade schema."""
    pass
