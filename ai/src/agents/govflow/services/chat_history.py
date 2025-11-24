# ai/src/agents/govflow/services/chat_history.py
from langchain_community.chat_message_histories import SQLChatMessageHistory
from sqlalchemy import create_engine
from data.db import engine  

def get_govflow_chat_history(session_id: str):
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="govflow_chat_history"  
    )