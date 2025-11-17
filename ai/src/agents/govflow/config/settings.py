
# import os
# from dotenv import load_dotenv


# load_dotenv()
# DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://mindstate:mindstate_password@localhost:5432/mindstate")
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")


import os
from dotenv import load_dotenv
from pydantic_settings import BaseSettings 

# Charger .env
load_dotenv()

class Settings(BaseSettings):
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://mindstate:mindstate_password@localhost:5432/mindstate"
    )

    # API Key dédiée GovFlow
    OPENAI_API_KEY_GOVFLOW: str = os.getenv("OPENAI_API_KEY_GOVFLOW")

    class Config:
        case_sensitive = True


# Objet global importable
settings = Settings()
