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
agents = Table(
    "agents",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String),
    Column("description", Text),
    Column("base_prompt", Text),
    Column("temperature", String),
    Column("client_id", String),
)


async def get_all_agents():
    query = agents.select()
    return await database.fetch_all(query)

async def save_agent(agent_data):
    query = agents.insert().values(**agent_data)
    await database.execute(query)

async def get_agent(agent_id: str):
    query = agents.select().where(agents.c.id == agent_id)
    return await database.fetch_one(query)



engine = create_engine(
    SQLITE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in SQLITE_URL else {}
)
metadata.create_all(engine)
