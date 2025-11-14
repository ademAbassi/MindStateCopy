# # from datetime import datetime, timezone
# # import json
# # from sqlalchemy import create_engine
# # from sqlalchemy.orm import sessionmaker
# # from src.agents.govflow.db.models import Document, Base, DocumentAnalysis
# # import os

# # DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")

# # engine = create_engine(DATABASE_URL)
# # SessionLocal = sessionmaker(bind=engine)




# # def save_raw_document(file_path, raw_text):
# #     """Saves the raw text into the documents table."""

# #     session = SessionLocal()
# #     doc = Document(
# #         file_path=file_path,
# #         raw_text=raw_text,
# #         status="extracted",
# #         created_at=datetime.now(timezone.utc)
# #     )
# #     session.add(doc)
# #     session.commit()
# #     session.refresh(doc)
# #     session.close()
# #     return doc.id


# # def save_analysis(document_id, analysis_data):
    
# #     session = SessionLocal()
# #     analysis = DocumentAnalysis(
# #         document_id=document_id,
# #         type_document=analysis_data.get("type_document"),
# #         auteur=analysis_data.get("auteur"),
# #         date=analysis_data.get("date"),
# #         informations_cles=json.dumps(analysis_data.get("informations_cles")),
# #         resume=analysis_data.get("resume"),
# #         service_concerne=analysis_data.get("service_concerne")
# #     )
# #     session.add(analysis)

# #     # doc = session.query(Document).get(document_id)
# #     doc = session.get(Document, document_id)

# #     if doc:
# #         doc.status = "analyzed"

# #     session.commit()
# #     session.close()



# from datetime import datetime, timezone
# import json
# from sqlalchemy import create_engine
# from sqlalchemy.orm import sessionmaker
# from src.agents.govflow.db.models import Document, Base, DocumentAnalysis
# import os

# DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")

# engine = create_engine(DATABASE_URL)
# SessionLocal = sessionmaker(bind=engine)


# def save_raw_document(file_path, raw_text):
#     """Saves the raw text into the documents table."""
#     session = SessionLocal()
#     try:
#         doc = Document(
#             file_path=file_path,
#             raw_text=raw_text,
#             status="extracted",
#             created_at=datetime.now(timezone.utc)
#         )
#         session.add(doc)
#         session.commit()
#         session.refresh(doc)
#         return doc.id
#     finally:
#         session.close()


# def save_analysis(document_id, analysis_data):
#     """Saves analysis results linked to a document."""
#     session = SessionLocal()
#     try:
#         analysis = DocumentAnalysis(
#             document_id=document_id,
#             type_document=analysis_data.get("type_document"),
#             auteur=analysis_data.get("auteur"),
#             date=analysis_data.get("date"),
#             informations_cles=json.dumps(analysis_data.get("informations_cles", [])),
#             resume=analysis_data.get("resume"),
#             service_concerne=analysis_data.get("service_concerne")
#         )
#         session.add(analysis)

#         doc = session.get(Document, document_id)
#         if doc:
#             doc.status = "analyzed"

#         session.commit()
#     finally:
#         session.close()



# src/agents/govflow/db/db_utils.py
from datetime import datetime, timezone
import json
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from src.agents.govflow.db.models import Document, DocumentAnalysis
import os


DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://mindstate:mindstate_password@localhost:5432/mindstate")


engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)

def save_raw_document(file_path, raw_text):
    session = SessionLocal()
    try:
        doc = Document(
            file_path=file_path,
            raw_text=raw_text,
            status="extracted",
            created_at=datetime.now(timezone.utc)
        )
        session.add(doc)
        session.commit()
        session.refresh(doc)
        return doc.id
    finally:
        session.close()

def save_analysis(document_id, analysis_data):
    session = SessionLocal()
    try:
        analysis = DocumentAnalysis(
            document_id=document_id,
            type_document=analysis_data.get("type_document"),
            auteur=analysis_data.get("author"),
            date=analysis_data.get("date"),
            informations_cles=json.dumps(analysis_data.get("key_information")),
            resume=analysis_data.get("summary"),
            service_concerne=analysis_data.get("relevant_department")
        )
        session.add(analysis)

        doc = session.get(Document, document_id)
        if doc:
            doc.status = "analyzed"

        session.commit()
        print(f"[✔️] Analyse sauvegardée pour le document {document_id}")
    finally:
        session.close()
