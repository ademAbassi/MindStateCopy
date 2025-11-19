import os
import uuid
from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.clients.object.minio_storage import upload_file
from ai.src.agents.doc_insight.services.file_handler import file_handler
from ai.src.agents.doc_insight.utils.logger import log

class DocumentService:

    def __init__(self):
        self.active_sessions = {}   
        self.current_session_id = None  

    def upload_markdown(self, markdown_path: str) -> str:
        """
        Uploads a local markdown file to MinIO and returns the document ID (object name).
        """

        document_id = f"{uuid.uuid4()}.md"
        upload_file(markdown_path, object_name=document_id)
        return document_id

    def load_markdown(self, document_id: str) -> str:
        """
        Load markdown text from MinIO using the file_handler utility.
        """
        try:
            # 1. Use the singleton handler to load the file bytes
            markdown_bytes = file_handler.load_file(document_id)
            
            text = markdown_bytes.decode("utf-8")

            return text
        
        except FileNotFoundError:
            raise
        
        except Exception as e:
            log.error(f"Failed to decode markdown content for '{document_id}': {e}")
            raise IOError(f"Failed to decode document '{document_id}': {e}")

    def initialize_agent(self, document_id: str, session_id: str, engine):
        """
        Initializes the conversational agent by loading the markdown content.
        """
        markdown = self.load_markdown(document_id)
        agent = ConversationalDocInsightAgent(
            document_markdown=markdown,
            session_id=session_id,
            engine=engine
        )
        return agent

    def set_current_session(self, session_id):
        self.current_session_id = session_id

    def get_current_session(self):
        if self.current_session_id is None:
            raise ValueError("No active session found")
        return self.current_session_id

document_service = DocumentService()