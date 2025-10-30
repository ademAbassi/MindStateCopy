import os
from sqlalchemy import create_engine, MetaData, Table, Column, String, Text
from databases import Database

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./agents.db")
database = Database(DATABASE_URL)
metadata = MetaData()

clients = Table(
    "clients",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String),
    Column("prompt", Text),
)

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
metadata.create_all(engine)
