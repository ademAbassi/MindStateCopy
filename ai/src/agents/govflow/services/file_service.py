import os
import tempfile
import requests
from pathlib import Path
from ai.src.clients.object.minio_storage import upload_file, download_file, get_presigned_url, MINIO_URL ,  list_objects, object_exists

class GovflowFileService:
    """Gère les fichiers (local, URL, MinIO) pour GovFlow."""

    def __init__(self, bucket="mindstate"):
        self.bucket = bucket

    def resolve_file(self, file_path: str) -> str:
        """Télécharge si URL, sinon retourne chemin local."""
        if file_path.startswith("http://") or file_path.startswith("https://"):
            response = requests.get(file_path)
            response.raise_for_status()

            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
            tmp.write(response.content)
            tmp.close()
            return tmp.name

        return file_path

    def upload_to_storage(self, file_path: str, object_name: str = None, presign=True, department: str = None):
        """Télécharge un fichier vers MinIO avec le nom exact du fichier d'origine."""
        # Extraire uniquement le nom du fichier à partir du chemin complet
        object_name = object_name or os.path.basename(file_path)  # Utilise seulement le nom de fichier sans chemin
        # Normaliser department -> préfixe
        if department:
            # éviter doubles slash et espaces bizarres
            safe_department = department.strip().replace("\\", "/")
            object_name_final = f"{safe_department}/{object_name}"
        else:
            object_name_final = object_name
        # Upload du fichier avec le nom du fichier d'origine
        upload_file(file_path, object_name_final, self.bucket)
        # Générer une URL pré-signée si nécessaire
        if presign:
            url = get_presigned_url(object_name_final, bucket_name=self.bucket)
        else:
            url = f"http://{MINIO_URL}/{self.bucket}/{object_name_final}"
        return {
            "file_url": url,
            "file_id": object_name,
            "bucket": self.bucket
        }

    def load_from_storage(self, object_name: str, download_dir: str = None):
        """Télécharge depuis MinIO dans un fichier spécifique du répertoire de destination."""
        # Si aucun répertoire de téléchargement n'est spécifié, utilisez le répertoire par défaut
        download_dir = download_dir or "ai/src/agents/govflow/data/download"
        
        # Assurez-vous que le répertoire de téléchargement existe
        Path(download_dir).mkdir(parents=True, exist_ok=True)
        
        # Définir le chemin complet pour le fichier téléchargé
        download_path = os.path.join(download_dir, object_name)  # Utilise le nom exact du fichier

        # Télécharger le fichier à l'emplacement spécifié
        download_file(object_name, download_path, self.bucket)
        
        return download_path  # Retourne le chemin du fichier téléchargé
    
    
    #  NEW: check if object exists
    def exists_in_storage(self, object_name: str) -> bool:
        try:
            return object_exists(object_name, bucket_name=self.bucket)
        except Exception:
            return False

    #  NEW: list all objects in a MinIO prefix/department
    def list_department_objects(self, department: str):
        prefix = department.strip().replace("\\", "/").rstrip("/") + "/"
        try:
            return list_objects(prefix=prefix, bucket_name=self.bucket)
        except Exception:
            return []

    #  NEW: download all objects from department into local folder
    def download_department(self, department: str, local_dir: str):
        Path(local_dir).mkdir(parents=True, exist_ok=True)
        objects = self.list_department_objects(department)

        downloaded = []
        for obj in objects:
            obj_name = obj if isinstance(obj, str) else obj.get("object_name")
            if not obj_name:
                continue

            local_path = os.path.join(local_dir, os.path.basename(obj_name))
            try:
                download_file(obj_name, local_path, self.bucket)
                downloaded.append(local_path)
            except Exception as e:
                print(f"[MinIO download skip] {obj_name}: {e}")

        return downloaded


file_service = GovflowFileService()

