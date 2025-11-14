import os
from dotenv import load_dotenv

load_dotenv()

# OpenAI Config
API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
MODEL = "gpt-4.1-mini"

# SMTP Config
SMTP_SERVER = os.getenv("SMTP_SERVER")
SMTP_PORT = os.getenv("SMTP_PORT")
SMTP_EMAIL = os.getenv("SMTP_EMAIL")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
