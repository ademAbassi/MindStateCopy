# ai/src/agents/scrapper/services/chat_agent.py
import os
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_community.utilities import SQLDatabase
from langchain_community.agent_toolkits import create_sql_agent
from langchain_openai import ChatOpenAI

from ..chat_prompt import CHAT_SYSTEM_PROMPT
from ..utils.logger import log

from ai.src.data.db import engine


# Use the same DATABASE_URL as the rest of the application
DATABASE_URL = os.getenv("DATABASE_URL")


def create_tender_agent(streaming: bool = False):
    """
    Create a fresh tender chat agent instance.
    This sets up the LangChain SQL Agent scoped ONLY to the normalized_tenders table.
    """
    log.info(f"[CHAT_AGENT] Creating tender SQL agent, streaming={streaming}")
    
    # 1. Setup LLM
    llm = ChatOpenAI(
        model="gpt-4o",
        api_key=os.getenv("OPENAI_API_KEY_SCRAPPER_CHAT_AGENT"),
        temperature=0,
        streaming=streaming,
    )

    # 2. Setup SQL Database connection (scoped strictly to normalized_tenders)
    sql_db = SQLDatabase.from_uri(
        DATABASE_URL, 
        include_tables=["normalized_tenders"],
        engine_args={"echo": False}
    )

    # 3. Create the SQL Agent
    # This automatically includes 4 tools: sql_db_query, sql_db_schema, sql_db_list_tables, sql_db_query_checker
    agent = create_sql_agent(
        llm=llm,
        db=sql_db,
        agent_type="openai-tools",
        prefix=CHAT_SYSTEM_PROMPT,
        verbose=True
    )

    return agent


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """ Get or create chat history for a conversation from the database """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="tender_chat"
    )
