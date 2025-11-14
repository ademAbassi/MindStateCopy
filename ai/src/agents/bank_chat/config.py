import os
from dotenv import load_dotenv

# Load .env at project root
load_dotenv()

API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")  

if not API_KEY:
    raise Exception("❌ OPENAI_API_KEY_AYET is missing in .env")

OPENAI_URL = "https://api.openai.com/v1/chat/completions"
MODEL = "gpt-4.1-mini"
