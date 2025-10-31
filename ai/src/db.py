import os
from sqlalchemy import create_engine, MetaData, Table, Column, String, Text
from databases import Database

SQLITE_URL = os.getenv("SQLITE_URL")
database = Database(SQLITE_URL)
metadata = MetaData()

clients = Table(
    "clients",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String),
    Column("prompt", Text),
)

engine = create_engine(SQLITE_URL, connect_args={"check_same_thread": False} if "sqlite" in SQLITE_URL else {})
metadata.create_all(engine)
