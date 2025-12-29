# ai/src/agents/insight_agent/db/create_tables.py



from ai.src.agents.insight_agent.db.models import Base
from ai.src.data.db import engine

# Create tables
Base.metadata.create_all(bind=engine)
print("Tables créées ✅")
