import os
import json
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

engine = create_engine(os.getenv('DATABASE_URL'))
conv_id = 'e7e7c774-0a05-4eb6-b5dd-e6a06f0d26f8'

with engine.connect() as conn:
    result = conn.execute(text("SELECT message FROM generic_agent_history WHERE session_id=:id"), {"id": conv_id})
    for row in result:
        msg = json.loads(row[0])
        role = msg.get('type')
        content = msg.get('data', {}).get('content', '')
        print(f"[{role}]: {content}")
        if 'additional_kwargs' in msg.get('data', {}):
            tool_calls = msg['data']['additional_kwargs'].get('tool_calls')
            if tool_calls:
                print(f"  Tool Calls: {[tc['function']['name'] for tc in tool_calls]}")
