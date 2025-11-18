from __future__ import annotations
import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool
from dotenv import load_dotenv

# Load env vars if available
load_dotenv()

# Alembic config
config = context.config
fileConfig(config.config_file_name)

from ai.src.data.models import Base
import ai.src.data.models  # noqa: F401
import ai.src.agents.recruiter.db.models  # noqa: F401
from ai.src.agents.govflow.db.models import Base
import ai.src.agents.finance_agent.db.models  # noqa: F401

target_metadata = Base.metadata

# Database URL
DB_URL = os.getenv("DATABASE_URL", config.get_main_option("sqlalchemy.url"))
config.set_main_option("sqlalchemy.url", DB_URL)


def run_migrations_offline():
    """Run migrations in 'offline' mode."""
    context.configure(
        url=DB_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    """Run migrations in 'online' mode."""
    connectable = create_engine(DB_URL, poolclass=pool.NullPool)

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
