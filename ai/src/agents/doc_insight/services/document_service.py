import os
import uuid
from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.clients.object.minio_storage import upload_file
from ai.src.agents.doc_insight.services.file_handler import file_handler
from ai.src.agents.doc_insight.utils.logger import log
from ai.src.agents.doc_insight.db.models import DocumentParsed
from sqlalchemy.orm import Session


class DocumentService:
    def __init__(self):
        self.active_sessions = {}   
        self.current_session_id = None  

    def upload_pdf(self, pdf_path: str) -> str:
        """
        Uploads the raw PDF to MinIO and returns the object name.
        """
        object_name = f"{uuid.uuid4()}.pdf"
        upload_file(pdf_path, object_name)
        return object_name
    
    def save_markdown_pg(self, db: Session, session_id: str, markdown: str):
        """
        Stores parsed markdown into Postgres under table documents_parsed.
        """
        doc_id = str(uuid.uuid4())
        db_entry = DocumentParsed(
            id=doc_id,
            session_id=session_id,
            markdown_document=markdown
        )
        db.add(db_entry)
        db.commit()
        db.refresh(db_entry)
        return db_entry.id
    
    def load_markdown_pg(self, db: Session, doc_id: str) -> str:
        record = db.query(DocumentParsed).filter(DocumentParsed.id == doc_id).first()
        if not record:
            raise FileNotFoundError("Markdown not found in database.")
        return record.markdown_document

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

    def initialize_agent(self, markdown_text: str, session_id: str, engine):
        """
        Initializes the conversational agent using markdown stored in Postgres.
        """
        agent = ConversationalDocInsightAgent(
            document_markdown=markdown_text,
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