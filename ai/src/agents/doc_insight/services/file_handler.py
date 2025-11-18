import tempfile
import os

from ai.src.clients.object.minio_storage import (
    download_file,
    delete_file as minio_delete_file,
    ensure_bucket_exists
)
from ai.src.agents.doc_insight.utils.logger import log


class FileHandler:
    """ Handle file operations for CV and JD documents using MinIO """

    def __init__(self):
        """Initialize file handler and ensure MinIO bucket exists."""
        ensure_bucket_exists()
        log.info("MinIO storage initialized")

    @staticmethod
    def load_file(file_path: str) -> bytes:
        """
        Load file from MinIO.

        Args:
            file_path: MinIO object path (e.g., "cvs/20241107_120000_resume.pdf")

        Returns:
            bytes: File content

        Raises:
            FileNotFoundError: If file doesn't exist
            IOError: If file read fails
        """
        try:
            # Download to temporary file
            with tempfile.NamedTemporaryFile(delete=False) as temp_file:
                temp_path = temp_file.name

            try:
                download_file(file_path, temp_path)

                # Read content
                with open(temp_path, 'rb') as f:
                    content = f.read()

                log.info(f"File loaded from MinIO: {file_path}")
                return content

            finally:
                # Clean up temp file
                if os.path.exists(temp_path):
                    os.remove(temp_path)

        except Exception as e:
            log.error(f"Failed to load file from MinIO: {e}")
            if "NoSuchKey" in str(e):
                raise FileNotFoundError(f"File not found in MinIO: {file_path}")
            raise IOError(f"Failed to load file: {e}")

    @staticmethod
    def delete_file(file_path: str) -> bool:
        """
        Delete file from MinIO.

        Args:
            file_path: MinIO object path

        Returns:
            bool: True if deleted successfully, False otherwise
        """
        try:
            minio_delete_file(file_path)
            log.info(f"File deleted from MinIO: {file_path}")
            return True

        except Exception as e:
            log.error(f"Failed to delete file from MinIO: {e}")
            return False


# Singleton instance
file_handler = FileHandler()
