# ai\src\agents\bank_chat\config.py
import os
from dotenv import load_dotenv

load_dotenv()

# OpenAI Config
API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
MODEL = "gpt-4.1-mini"

# Microsoft Graph Config
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL")
