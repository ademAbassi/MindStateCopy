"""
Custom Chat Message History with user_id and created_at support.
"""
from typing import Optional, List
from datetime import datetime, timezone
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from sqlalchemy import text


class CustomChatHistory(SQLChatMessageHistory):
    """
    Extension de SQLChatMessageHistory qui ajoute automatiquement
    user_id et created_at lors de l'ajout de messages.
    """
    
    def __init__(
        self,
        session_id: str,
        connection: any,
        table_name: str = "govflow_history",
        user_id: Optional[str] = None  # UUID string
    ):
        """
        Initialize CustomChatHistory.
        
        Args:
            session_id: Unique session identifier
            connection: SQLAlchemy engine or connection
            table_name: Name of the table (default: govflow_history)
            user_id: User ID (UUID string) to associate with messages
        """
        super().__init__(
            session_id=session_id,
            connection=connection,
            table_name=table_name
        )
        self.user_id = user_id
        self._table_name = table_name  #  Store table_name as instance variable
    
    def add_message(self, message: BaseMessage) -> None:
        """
        Add a message to the history and update user_id and created_at.
        
        Args:
            message: The message to add
        """
        # Appeler la méthode parent pour insérer le message normalement
        super().add_message(message)
        
        # Ensuite, mettre à jour user_id et created_at pour le dernier message inséré
        if self.user_id is not None:
            with self.engine.connect() as connection:
                # Mettre à jour le dernier message de cette session
                update_query = text(f"""
                    UPDATE {self._table_name}
                    SET user_id = :user_id
                    WHERE id = (
                        SELECT id 
                        FROM {self._table_name}
                        WHERE session_id = :session_id
                        ORDER BY id DESC
                        LIMIT 1
                    )
                """)
                
                connection.execute(
                    update_query,
                    {"user_id": self.user_id, "session_id": self.session_id}
                )
                connection.commit()
    
    def add_messages(self, messages: List[BaseMessage]) -> None:
        """
        Add multiple messages to the history.
        
        Args:
            messages: List of messages to add
        """
        # Pour chaque message, utiliser add_message qui gère user_id
        for message in messages:
            self.add_message(message)
