
import os
from dotenv import load_dotenv


load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://mindstate:mindstate_password@localhost:5432/mindstate")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")