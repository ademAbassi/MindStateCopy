import os
import tempfile
import requests
from pathlib import Path
from ai.src.clients.object.minio_storage import upload_file, download_file, get_presigned_url, MINIO_URL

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

    def upload_to_storage(self, file_path: str, object_name: str = None, presign=True):
        """Télécharge un fichier vers MinIO avec le nom exact du fichier d'origine."""
        # Extraire uniquement le nom du fichier à partir du chemin complet
        object_name = object_name or os.path.basename(file_path)  # Utilise seulement le nom de fichier sans chemin

        # Upload du fichier avec le nom du fichier d'origine
        upload_file(file_path, object_name, self.bucket)

        # Générer une URL pré-signée si nécessaire
        if presign:
            url = get_presigned_url(object_name, bucket_name=self.bucket)
        else:
            url = f"http://{MINIO_URL}/{self.bucket}/{object_name}"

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


file_service = GovflowFileService()


# import os
# import tempfile
# import requests
# from pathlib import Path
# from ai.src.clients.object.minio_storage import upload_file, download_file, get_presigned_url, MINIO_URL

# class GovflowFileService:
#     """Gère les fichiers (local, URL, MinIO) pour GovFlow."""

#     def __init__(self, bucket="mindstate"):
#         self.bucket = bucket

#     def resolve_file(self, file_path: str) -> str:
#         """Télécharge si URL, sinon retourne chemin local."""
#         if file_path.startswith("http://") or file_path.startswith("https://"):
#             response = requests.get(file_path)
#             response.raise_for_status()

#             tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
#             tmp.write(response.content)
#             tmp.close()
#             return tmp.name

#         return file_path

#     def upload_to_storage(self, file_path: str, object_name: str = None, presign=True):
#         object_name = object_name or os.path.basename(file_path)
#         upload_file(file_path, object_name, self.bucket)

#         if presign:
#             url = get_presigned_url(object_name, bucket_name=self.bucket)
#         else:
#             url = f"http://{MINIO_URL}/{self.bucket}/{object_name}"

#         return {
#             "file_url": url,
#             "file_id": object_name,
#             "bucket": self.bucket
#         }

#     def load_from_storage(self, object_name):
#         """Télécharge depuis MinIO dans un fichier temporaire."""
#         tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
#         tmp.close()
#         download_file(object_name, tmp.name, self.bucket)
#         return tmp.name


# file_service = GovflowFileService()



# import os
# import tempfile
# import requests
# from pathlib import Path
# from ai.src.clients.object.minio_storage import upload_file, download_file, get_presigned_url, MINIO_URL

# class GovflowFileService:
#     """Gère les fichiers (local, URL, MinIO) pour GovFlow."""

#     def __init__(self, bucket="mindstate"):
#         self.bucket = bucket

#     def resolve_file(self, file_path: str) -> str:
#         """Télécharge si URL, sinon retourne chemin local."""
#         if file_path.startswith("http://") or file_path.startswith("https://"):
#             response = requests.get(file_path)
#             response.raise_for_status()

#             tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
#             tmp.write(response.content)
#             tmp.close()
#             return tmp.name

#         return file_path

#     def upload_to_storage(self, file_path: str, object_name: str = None, presign=True):
#         object_name = object_name or os.path.basename(file_path)
#         upload_file(file_path, object_name, self.bucket)

#         if presign:
#             url = get_presigned_url(object_name, bucket_name=self.bucket)
#         else:
#             url = f"http://{MINIO_URL}/{self.bucket}/{object_name}"

#         return {
#             "file_url": url,
#             "file_id": object_name,
#             "bucket": self.bucket
#         }

#     def load_from_storage(self, object_name: str, download_dir: str = None):
#         """Télécharge depuis MinIO dans un fichier spécifique du répertoire de destination."""
#         # Si aucun répertoire de téléchargement n'est spécifié, utilisez le répertoire par défaut
#         download_dir = download_dir or "ai/src/agents/govflow/data/download"
        
#         # Assurez-vous que le répertoire de téléchargement existe
#         Path(download_dir).mkdir(parents=True, exist_ok=True)
        
#         # Définir le chemin complet pour le fichier téléchargé
#         download_path = os.path.join(download_dir, object_name)
        
#         # Télécharger le fichier à l'emplacement spécifié
#         download_file(object_name, download_path, self.bucket)
        
#         return download_path  # Retourne le chemin du fichier téléchargé


# file_service = GovflowFileService()




