from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context
from os import getenv
import sys, os

from ai.src.data.models import Base

# add src/data to path so Alembic can import your models
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Alembic Config object
config = context.config

# Load database URL from env or fallback to default
url = getenv("DATABASE_URL", "postgresql+psycopg2://mindstate:mindstate_password@localhost:5432/mindstate")
config.set_main_option("sqlalchemy.url", url)

# Logging setup
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Import your SQLAlchemy models here
#from models import Base  # adjust the path if needed

target_metadata = Base.metadata


def run_migrations_offline():
    """Run migrations in 'offline' mode."""
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
