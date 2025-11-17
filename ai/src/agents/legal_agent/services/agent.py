from typing import Dict, Any
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
import uuid

from ..config import settings
from ..prompts import LegalPrompts
from ..utils import logger


class LegalAgent:
    def __init__(self, session_id: str):
        self.llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.OPENAI_API_KEY_LEGAL,
            temperature=settings.temperature,
            max_tokens=settings.max_tokens,
        )
        self.session_id = session_id
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=settings.DATABASE_URL,
            table_name="legal_agent_history"
        )
        logger.info(f"Legal Agent initialized for session: {session_id}")

    def chat(self, user_message: str) -> Dict[str, Any]:
        messages = [SystemMessage(content=LegalPrompts.system_prompt())]
        messages.extend(self.chat_history.messages)
        messages.append(HumanMessage(content=user_message))

        response = self.llm.invoke(messages)

        self.chat_history.add_user_message(user_message)
        self.chat_history.add_ai_message(response.content)

        return {
            "success": True,
            "response": response.content,
            "session_id": self.session_id
        }


def create_session() -> str:
    """Create a new session ID"""
    return str(uuid.uuid4())
