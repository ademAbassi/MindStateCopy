import os
import uuid
import shutil
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.responses import FileResponse, JSONResponse


from ai.src.agents.govflow.services.agent import analyze_document
from ai.src.agents.govflow.db.models import Document, DocumentAnalysis
from ai.src.agents.govflow.db.db_utils import SessionLocal

# --------------------------------------------------------------------------- #
# Directories
# --------------------------------------------------------------------------- #
UPLOAD_DIR = Path("ai/src/agents/govflow/data/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# --------------------------------------------------------------------------- #
# FastAPI App
# --------------------------------------------------------------------------- #
app = FastAPI(
    title="GovFlow Agent API",
    description="Analyse automatique de documents gouvernementaux (PDF, DOCX, TXT) avec stockage PostgreSQL.",
    version="1.0.0"
)


# --------------------------------------------------------------------------- #
# Health Check
# --------------------------------------------------------------------------- #
@app.get("/")
def home() -> Dict[str, str]:
    """Simple health check endpoint."""
    return {"message": "API GovFlow opérationnelle. Utilisez POST /analyze pour lancer une analyse."}


# --------------------------------------------------------------------------- #
# Upload & Analyze Document
# --------------------------------------------------------------------------- #
from fastapi import HTTPException, UploadFile, File
from ai.src.agents.govflow.db.models import Document
from ai.src.agents.govflow.db.db_utils import SessionLocal
import uuid, shutil

@app.post("/analyze")
async def upload_and_analyze(
    file: UploadFile = File(..., description="Document PDF, DOCX ou TXT"),
) -> dict:
    """Upload, analyse et enregistre le document, puis retourne son id."""
    
    if not file.filename.lower().endswith((".pdf", ".docx", ".txt")):
        raise HTTPException(status_code=400, detail="Formats supportés : PDF, DOCX, TXT.")
    
    # Sauvegarde locale
    file_id = uuid.uuid4().hex[:8]
    saved_name = f"{file_id}_{file.filename}"
    saved_path = UPLOAD_DIR / saved_name

    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de l’enregistrement : {e}")

    session = SessionLocal()
    try:
        # Créer l’entrée Document
        doc = Document(
            file_path=str(saved_path),
            status="analyzed"
        )
        session.add(doc)
        session.commit()
        session.refresh(doc)  

        
        try:
            analyze_document(str(saved_path))
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Échec de l’analyse du document : {e}")

        return {
            "message": "Analyse terminée avec succès.",
            "file": saved_name,
          
        }
    finally:
        session.close()



# --------------------------------------------------------------------------- #
# Get All Documents
# --------------------------------------------------------------------------- #
@app.get("/documents", response_model=List[Dict])
def list_documents():
    """Retourne la liste des documents analysés."""
    session = SessionLocal()
    docs = session.query(Document).all()
    data = [
        {
            "id": d.id,
            "file_path": d.file_path,
            "status": d.status,
            "created_at": d.created_at
        }
        for d in docs
    ]
    session.close()
    return data


# # --------------------------------------------------------------------------- #
# # Get Analysis by Document ID
# # --------------------------------------------------------------------------- #
# @app.get("/analysis/{doc_id}")
# def get_analysis(doc_id: int):
#     """Retourne le résultat de l’analyse d’un document."""
#     session = SessionLocal()
#     analysis = session.query(DocumentAnalysis).filter_by(document_id=doc_id).first()
#     if not analysis:
#         session.close()
#         raise HTTPException(status_code=404, detail="Analyse introuvable.")

#     result = {
#         "id": analysis.id,
#         "type_document": analysis.type_document,
#         "auteur": analysis.auteur,
#         "date": analysis.date,
#         "resume": analysis.resume,
#         "service_concerne": analysis.service_concerne,
#         "informations_cles": analysis.informations_cles,
#         "created_at": analysis.created_at
#     }
#     session.close()
#     return JSONResponse(content=result)


@app.get("/analysis/{doc_id}")
def get_analysis(doc_id: int):
    """Retourne le résultat de l’analyse d’un document."""
    Session = SessionLocal()
    
    try:
        # Chercher l’analyse correspondante
        analysis = Session.query(DocumentAnalysis).filter_by(document_id=doc_id).first()
        if not analysis:
            raise HTTPException(status_code=404, detail="Analyse introuvable.")
        
        # Construire la réponse JSON (convertir le datetime)
        result = {
            "id": analysis.id,
            "type_document": analysis.type_document,
            "auteur": analysis.auteur,
            "date": analysis.date,
            "resume": analysis.resume,
            "service_concerne": analysis.service_concerne,
            "informations_cles": analysis.informations_cles,
            "created_at": analysis.created_at.isoformat() if analysis.created_at else None
        }

        return JSONResponse(content=result)
    
    finally:
        
        Session.close()



# --------------------------------------------------------------------------- #
# Download Raw Text
# --------------------------------------------------------------------------- #
# @app.get("/download/raw/{doc_id}")
# def download_raw_text(doc_id: int):
#     """Télécharge le texte brut extrait du document."""
#     session = SessionLocal()
#     doc = session.query(Document).get(doc_id)
#     session.close()

#     if not doc:
#         raise HTTPException(status_code=404, detail="Document non trouvé.")

#     txt_path = Path(f"outputs/raw_{doc_id}.txt")
#     txt_path.write_text(doc.raw_text, encoding="utf-8")

#     return FileResponse(path=txt_path, filename=f"document_{doc_id}.txt", media_type="text/plain")





@app.get("/download/raw/{doc_id}")
def download_raw_text(doc_id: int):
    """Télécharge le texte brut extrait du document."""
    session = SessionLocal()
    try:
        # Récupérer le document
        doc = session.query(Document).filter_by(id=doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document non trouvé.")

        # Créer le dossier si nécessaire
        output_dir = Path("outputs")
        output_dir.mkdir(parents=True, exist_ok=True)

        # Écrire le texte dans un fichier
        txt_path = output_dir / f"raw_{doc_id}.txt"
        txt_path.write_text(doc.raw_text or "", encoding="utf-8")

        # Retourner le fichier
        return FileResponse(
            path=txt_path,
            filename=f"document_{doc_id}.txt",
            media_type="text/plain"
        )
    finally:
        session.close()