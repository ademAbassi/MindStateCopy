"""change_user_id_type_to_string

Revision ID: change_user_id_type
Revises: caa8301a098d
Create Date: 2025-12-24 14:58:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'change_user_id_type'
down_revision: Union[str, Sequence[str], None] = 'caa8301a098d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Change user_id from INTEGER to VARCHAR (String) if it's currently INTEGER."""
    
    from sqlalchemy import inspect
    
    # Get database connection
    bind = op.get_bind()
    inspector = inspect(bind)
    
    # Get column information
    columns = inspector.get_columns("govflow_history")
    user_id_column = next((col for col in columns if col["name"] == "user_id"), None)
    
    if user_id_column:
        current_type = str(user_id_column["type"]).upper()
        
        # Check if user_id is INTEGER type
        if "INTEGER" in current_type or "INT" in current_type:
           
            
            # Convert INTEGER to VARCHAR
            op.execute("""
                ALTER TABLE govflow_history 
                ALTER COLUMN user_id TYPE VARCHAR 
                USING user_id::VARCHAR;
            """)
            
            
        


def downgrade() -> None:
    """Revert user_id from VARCHAR to INTEGER."""
    
    op.execute("""
        ALTER TABLE govflow_history 
        ALTER COLUMN user_id TYPE INTEGER 
        USING user_id::INTEGER;
    """)
