"""add_missing_user_columns

Revision ID: 5f21cbc73004
Revises: aab202f8f7aa
Create Date: 2026-02-11 23:33:35.281543

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5f21cbc73004'
down_revision: Union[str, Sequence[str], None] = 'aab202f8f7aa'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add missing columns to users table."""
    # Add requests column (integer, not null, default 0)
    op.execute("""
        ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS requests INTEGER NOT NULL DEFAULT 0
    """)
    
    # Add requests_limit column (integer, nullable)
    op.execute("""
        ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS requests_limit INTEGER
    """)
    
    # Add costs column (double precision, not null, default 0.0)
    op.execute("""
        ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS costs DOUBLE PRECISION NOT NULL DEFAULT 0.0
    """)
    
    # Add costs_limit column (double precision, nullable)
    op.execute("""
        ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS costs_limit DOUBLE PRECISION
    """)


def downgrade() -> None:
    """Remove the added columns from users table."""
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS costs_limit")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS costs")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS requests_limit")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS requests")
