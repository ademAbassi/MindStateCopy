import os
from dotenv import load_dotenv

load_dotenv()

# OpenAI Config
API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
MODEL = "gpt-4.1-mini"



# Microsoft Graph Config
TENANT_ID = os.getenv("TENANT_ID")
CLIENT_ID = os.getenv("CLIENT_ID")
CLIENT_SECRET = os.getenv("CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL")
