# ai/src/agents/finance_agent/api/routes/utils.py
import os
from fastapi import HTTPException
from ...services.file_service import file_service
from ...utils.logger import log

def get_local_path(file_id: str, bucket: str = "mindstate") -> str:
    """
    Télécharge un fichier depuis MinIO et retourne le chemin local.
    """
    try:
        local_path = file_service.load_from_storage(
            object_name_or_url=file_id,
            bucket_name=bucket
        )
        log.info(f"Downloaded {file_id} → {local_path}")
        return local_path
    except Exception as e:
        log.error(f"File {file_id} not found or download failed")
        raise HTTPException(status_code=404, detail=f"File {file_id} not found in storage")

def cleanup_temp_file(path: str):
    """Nettoie un fichier temporaire en silence"""
    try:
        os.remove(path)
        log.debug(f"Cleaned temp file: {path}")
    except Exception:
        pass  # on s'en fiche