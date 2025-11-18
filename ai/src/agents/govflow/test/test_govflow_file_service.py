

import os
from ai.src.agents.govflow.services.file_service import GovflowFileService

def test_resolve_file_local():
    service = GovflowFileService()
    file_path = "ai/src/agents/govflow/data/govflow_test.pdf"  # Fichier à résoudre
    resolved = service.resolve_file(file_path)
    print("Resolved local file:", resolved)

def test_resolve_file_url():
    service = GovflowFileService()
    url = "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf"
    resolved = service.resolve_file(url)
    print("Downloaded file from URL:", resolved, "-- size:", os.path.getsize(resolved))

def test_upload():
    service = GovflowFileService()
    file_path = "ai/src/agents/govflow/data/govflow_test.pdf"  # Fichier local avec son chemin complet
    # Upload en passant seulement le nom du fichier extrait
    response = service.upload_to_storage(file_path)  # Le nom du fichier est automatiquement utilisé pour MinIO
    print("Upload result:", response)

def test_download():
    service = GovflowFileService()
    # Télécharger le fichier à partir de MinIO et l'enregistrer dans le répertoire de téléchargement
    download_dir = "ai/src/agents/govflow/data/download"
    file_path = service.load_from_storage("govflow_test.pdf", download_dir)  # Utilisation du même nom d'objet
    print(f"Downloaded from MinIO to: {file_path} -- exists: {os.path.exists(file_path)}")


if __name__ == "__main__":
    test_resolve_file_local()
    test_resolve_file_url()
    test_upload()
    test_download()


