import os
from sqlalchemy import create_engine, MetaData, Table, Column, String, Text
from databases import Database

from dotenv import load_dotenv
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
database = Database(DATABASE_URL)
metadata = MetaData()

users = Table(
    "users",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String),
    Column("prompt", Text),
)

engine = create_engine(DATABASE_URL, connect_args={})
metadata.create_all(engine)
