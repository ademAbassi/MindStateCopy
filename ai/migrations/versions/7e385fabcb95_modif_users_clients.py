"""modif users/clients

Revision ID: 7e385fabcb95
Revises: 24ab4d45b8c8
Create Date: 2025-12-12 14:29:05.835657

"""
from typing import Sequence, Union
from uuid import uuid4
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '7e385fabcb95'
down_revision: Union[str, Sequence[str], None] = '24ab4d45b8c8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade():
    # -------------------------
    # Make Client.name unique
    # -------------------------
    op.create_unique_constraint(
        "uq_clients_name",
        "clients",
        ["name"]
    )

    # -------------------------
    # Add foreign key for User.client_id
    # -------------------------
    # Clean invalid client_id values first
    op.execute("""
        UPDATE users
        SET client_id = NULL
        WHERE client_id IS NOT NULL
          AND client_id NOT IN (SELECT id FROM clients)
    """)

    # Create foreign key
    op.create_foreign_key(
        "fk_users_client_id",
        "users",
        "clients",
        ["client_id"],
        ["id"],
        ondelete="SET NULL"
    )

   # Create index only if not exists
    op.execute("""
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE c.relname = 'ix_users_client_id'
                  AND n.nspname = 'public'
            ) THEN
                CREATE INDEX ix_users_client_id ON users (client_id);
            END IF;
        END
        $$;
    """)