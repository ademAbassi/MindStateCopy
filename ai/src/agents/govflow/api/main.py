# # File: ai/src/agents/govflow/api/main.py
# from fastapi import FastAPI, UploadFile, File, HTTPException
# from fastapi.responses import JSONResponse
# from pathlib import Path
# import shutil
# import uuid
# import os
# import json
# from src.agents.govflow.services.agent import analyze_document
# from src.agents.govflow.db.db_utils import SessionLocal, Document, DocumentAnalysis

# UPLOAD_DIR = Path("src/agents/govflow/data/uploads")
# UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# app = FastAPI(
#     title="GovFlow Agent API",
#     description="Analyse automatique de documents gouvernementaux (PDF, DOCX, TXT) avec stockage PostgreSQL.",
#     version="1.0.0"
# )


# # Health Check

# @app.get("/")
# def home():
#     return {"message": "API GovFlow opérationnelle. Utilisez POST /analyze pour lancer une analyse."}



# # Upload & Analyze Document

# @app.post("/analyze")
# async def upload_and_analyze(file: UploadFile = File(..., description="Document PDF, DOCX ou TXT")):
#     if not file.filename.lower().endswith((".pdf", ".docx", ".txt")):
#         raise HTTPException(status_code=400, detail="Formats supportés : PDF, DOCX, TXT.")

#     # Save uploaded file
#     file_id = uuid.uuid4().hex[:8]
#     saved_name = f"{file_id}_{file.filename}"
#     saved_path = UPLOAD_DIR / saved_name
#     try:
#         with saved_path.open("wb") as buffer:
#             shutil.copyfileobj(file.file, buffer)
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=f"Erreur lors de l’enregistrement : {e}")

#     try:
#         # Analyze the document
#         analysis_data = analyze_document(saved_path)  # Returns JSON dict

#         if not analysis_data:
#             raise HTTPException(status_code=500, detail="Analyse introuvable après traitement.")

#         return JSONResponse(
#             content={
#                 "message": "Analyse terminée avec succès.",
#                 "file_id": file_id,
#                 "file_name": saved_name,
#                 "analysis": analysis_data
#             }
#         )

#     except Exception as e:
#         raise HTTPException(status_code=500, detail=f"Échec de l’analyse du document : {e}")


# # -------------------------------
# # List Documents

# @app.get("/documents")
# def list_documents():
#     session = SessionLocal()
#     docs = session.query(Document).all()
#     data = [
#         {
#             "id": d.id,
#             "file_path": d.file_path,
#             "status": d.status,
#             "created_at": d.created_at.isoformat() if d.created_at else None
#         }
#         for d in docs
#     ]
#     session.close()
#     return data


# # -------------------------------
# # Get Analysis by Document ID

# @app.get("/analysis/{doc_id}")
# def get_analysis(doc_id: int):
#     session = SessionLocal()
#     try:
#         analysis = session.query(DocumentAnalysis).filter_by(document_id=doc_id).first()
#         if not analysis:
#             raise HTTPException(status_code=404, detail="Analyse introuvable.")

#         result = {
#             "id": analysis.id,
#             "type_document": analysis.type_document,
#             "auteur": analysis.auteur,
#             "date": analysis.date,
#             "resume": analysis.resume,
#             "service_concerne": analysis.service_concerne,
#             "informations_cles": json.loads(analysis.informations_cles) if analysis.informations_cles else [],
#             "created_at": analysis.created_at.isoformat() if analysis.created_at else None
#         }
#         return JSONResponse(content=result)
#     finally:
#         session.close()



from fastapi import FastAPI
from ai.src.agents.govflow.api.router import router as govflow_router

app = FastAPI(title="GovFlow AI")

app.include_router(govflow_router)

@app.get("/")
def root():
    return {"message": "GovFlow API is running"}
