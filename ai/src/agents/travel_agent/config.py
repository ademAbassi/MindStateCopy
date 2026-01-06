# ai/src/agents/travel_agent/config.py
import os
from dotenv import load_dotenv

load_dotenv()

# OpenAI Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_TRAVEL_AGENT")

# Amadeus API Configuration
AMADEUS_CLIENT_ID = os.getenv("AMADEUS_CLIENT_ID")
AMADEUS_CLIENT_SECRET = os.getenv("AMADEUS_CLIENT_SECRET")
AMADEUS_API_URL = os.getenv("AMADEUS_API_URL", "https://test.api.amadeus.com")

# Token cache TTL (in seconds) - Amadeus tokens expire in ~30 min, cache for 25 min
TOKEN_CACHE_TTL = 25 * 60  # 25 minutes
