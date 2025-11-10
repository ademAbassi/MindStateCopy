import os
from datetime import datetime

from sqlalchemy import create_engine, MetaData, Table, Column, String, Text, Integer, DateTime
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
    Column("first_name", String, nullable=True),
    Column("last_name", String, nullable=True),
    Column("email", String, nullable=True),
    Column("phone", String, nullable=True),
    Column("prompt", String, nullable=True),
    Column("selected_agent", String, nullable=True),
    Column("status", String, default="offline"),
    Column("last_connection", DateTime, default=datetime.utcnow),
)

clients = Table(
    "clients",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String),
    Column("prompt", Text),
)

workspaces = Table(
    "workspaces",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String),
    Column("prompt", Text),
)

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

engine = create_engine(DATABASE_URL, connect_args={})
metadata.create_all(engine)

async def get_all_agents():
    query = agents.select()
    return await database.fetch_all(query)

async def save_agent(agent_data):
    query = agents.insert().values(**agent_data)
    return await database.execute(query)

async def get_agent(agent_id: str):
    query = agents.select().where(agents.c.id == agent_id)
    return await database.fetch_one(query)


# --- ✅ New function: Set selected agent for user ---
async def set_selected_agent_for_user(user_id: str, agent_id: str):
    """
    Set or update the selected agent for a specific user.
    Creates the user if not exists.
    """
    # Check if user exists
    existing_user = await database.fetch_one(
        users.select().where(users.c.id == user_id)
    )

    if existing_user:
        # Update existing user
        query = (
            users.update()
            .where(users.c.id == user_id)
            .values(selected_agent=agent_id)
        )
    else:
        # Create new user with selected agent
        query = users.insert().values(id=user_id, selected_agent=agent_id)

    await database.execute(query)
    return {"ok": True, "user_id": user_id, "selected_agent": agent_id}