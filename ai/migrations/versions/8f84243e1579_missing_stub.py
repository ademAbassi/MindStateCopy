"""Missing stub for lost migration revision.

This file was auto-generated to restore a broken Alembic migration chain.
The original migration file for this revision was deleted/lost. This stub
is a no-op placeholder so Alembic can locate this revision in the chain.

Revision ID: 8f84243e1579
Revises: None
Create Date: 2026-02-24
"""

from typing import Sequence, Union

from alembic import op  # noqa: F401


# revision identifiers, used by Alembic.
revision: str = '8f84243e1579'
down_revision: Union[str, Sequence[str], None] = None  # standalone root branch
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """No-op: original migration was lost; schema was already applied to DB."""
    pass


def downgrade() -> None:
    """No-op."""
    pass
