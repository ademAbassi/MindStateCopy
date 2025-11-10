from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from ai.src.Agents.govflow.db.models import Document, Base
import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)

def save_document(file_path, raw_text, category, status="Nouveau"):
    session = SessionLocal()
    doc = Document(file_path=file_path, raw_text=raw_text, category=category, status=status)
    session.add(doc)
    session.commit()
    session.close()
