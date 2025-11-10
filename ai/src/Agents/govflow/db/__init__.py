from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from ai.src.main import DATABASE_URL
from govflow.db.models import Base

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base.metadata.create_all(bind=engine)
