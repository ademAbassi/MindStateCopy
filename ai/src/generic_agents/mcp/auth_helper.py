# ai/src/generic_agents/mcp/auth_helper.py
import os
from google_auth_oauthlib.flow import InstalledAppFlow
from dotenv import load_dotenv

# Path to possible .env files
ENV_PATHS = [
    os.path.join(os.path.dirname(__file__), "../../../.env"),  # app/ai/.env
    os.path.join(os.path.dirname(__file__), "../../../../infra/dev/envs/.env.ai"),  # root/infra/dev/envs/.env.ai
]

for path in ENV_PATHS:
    if os.path.exists(path):
        load_dotenv(path)
        print(f"Loaded environment from: {path}")
        break

# Drive scope
SCOPES = ['https://www.googleapis.com/auth/drive']

def main():
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET")
    
    if not client_id or not client_secret:
        print("Error: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not found in .env.ai")
        print("Please ensure you've added them to your env file first.")
        return

    config = {
        "installed": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
        }
    }
    
    try:
        print("Starting OAuth flow...")
        print("Your browser should open automatically.")
        
        flow = InstalledAppFlow.from_client_config(config, SCOPES)
        # This will open your browser automatically
        creds = flow.run_local_server(port=0)
        
        print("\n" + "="*60)
        print("SUCCESS! Your Refresh Token is:")
        print(f"\n{creds.refresh_token}\n")
        print("Copy this token and paste it into GOOGLE_REFRESH_TOKEN in .env.ai")
        print("="*60)
        
    except Exception as e:
        print(f"\nError during authentication: {e}")

if __name__ == '__main__':
    main()
