# ai/src/data/db.py
from __future__ import annotations
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from  ai.src.data.base import Base
import ai.src.data.models

load_dotenv()

# Database URL (PostgreSQL by default)
DATABASE_URL = os.getenv("DATABASE_URL")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
#Base.metadata.create_all(bind=engine)

def get_db():
    """Provide a transactional scope around a series of operations."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
