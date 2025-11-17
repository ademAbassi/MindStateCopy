import os
import uuid
from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.clients.object.minio_storage import upload_file, download_file
from ai.src.agents.doc_insight.config.settings import settings
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

if not settings.DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is not set")

engine = create_engine(settings.DATABASE_URL, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

class DocumentService:

    def __init__(self):
        self.bucket = "documents"
        self.active_sessions = {}   

    def upload_markdown(self, markdown_path: str) -> str:
        document_id = f"{uuid.uuid4()}.md"
        upload_file(markdown_path, object_name=document_id, bucket_name=self.bucket)
        return document_id

    def load_markdown(self, document_id: str) -> str:
        temp_path = f"/tmp/{uuid.uuid4()}.md"

        try:
            download_file(document_id, temp_path, bucket_name=self.bucket)
        except Exception:
            # MinIO raises an exception when file doesn't exist
            raise FileNotFoundError(f"Document '{document_id}' does not exist.")

        with open(temp_path, "r", encoding="utf-8") as f:
            text = f.read()

        os.remove(temp_path)
        return text

    def initialize_agent(self, document_id: str, session_id: str, db):
        markdown = self.load_markdown(document_id)
        agent = ConversationalDocInsightAgent(
            document_markdown=markdown,
            session_id=session_id,
            engine=engine
        )
        return agent


document_service = DocumentService()