from typing import Literal
from datetime import datetime
import tempfile
import os

from ai.src.clients.object.minio_storage import (
    upload_file,
    download_file,
    delete_file as minio_delete_file,
    ensure_bucket_exists
)
from ai.src.agents.recruiter.utils.logger import log


class FileHandler:
    """ Handle file operations for CV and JD documents using MinIO """

    def __init__(self):
        """Initialize file handler and ensure MinIO bucket exists."""
        ensure_bucket_exists()
        log.info("MinIO storage initialized")

    @staticmethod
    def save_uploaded_file(file, file_type: Literal["jd", "cv"]) -> str:
        """
        Save uploaded file to MinIO.

        Args:
            file: File object (from FastAPI UploadFile)
            file_type: Type of file - either "jd" or "cv"

        Returns:
            str: MinIO object path (e.g., "cvs/20241107_120000_resume.pdf")

        Raises:
            ValueError: If file_type is invalid
            IOError: If file save fails
        """
        if file_type not in ["jd", "cv"]:
            raise ValueError(f"Invalid file_type: {file_type}. Must be 'jd' or 'cv'")

        try:
            # Generate unique filename with timestamp
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            original_filename = getattr(file, 'filename', 'unknown')
            unique_filename = f"{timestamp}_{original_filename}"

            # MinIO object path with folder structure
            folder = "cvs" if file_type == "cv" else "jds"
            object_name = f"{folder}/{unique_filename}"

            # FIX: ensure synchronous byte reading
            if hasattr(file, "file"):
                content = file.file.read()
            else:
                raise ValueError("Invalid file object: expected UploadFile")

            # Save to temporary file first (MinIO client needs file path)
            with tempfile.NamedTemporaryFile(delete=False) as temp_file:
                temp_file.write(content)
                temp_path = temp_file.name

            try:
                # Upload to MinIO
                url = upload_file(temp_path, object_name)
                log.info(f"File uploaded to MinIO: {object_name}")

                # Return object_name (not full URL) for consistency
                return object_name

            finally:
                # Clean up temp file
                if os.path.exists(temp_path):
                    os.remove(temp_path)

        except Exception as e:
            log.error(f"Failed to save file to MinIO: {e}")
            raise IOError(f"Failed to save file: {e}")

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


  # 🔹 NEW: generic save for workspace files
    @staticmethod
    def save_workspace_file(file, workspace_id: str) -> str:
        """
        Save uploaded file to MinIO under a specific workspace.

        Folder structure:
            workspaces/{workspace_id}/<timestamp>_<original_filename>

        Args:
            file: UploadFile from FastAPI
            workspace_id: ID of the workspace

        Returns:
            str: MinIO object path (e.g. "workspaces/<id>/20251203_101500_doc.pdf")
        """
        try:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            original_filename = getattr(file, "filename", "unknown")
            unique_filename = f"{timestamp}_{original_filename}"

            folder = f"workspaces/{workspace_id}"
            object_name = f"{folder}/{unique_filename}"

            if hasattr(file, "file"):
                content = file.file.read()
            else:
                raise ValueError("Invalid file object: expected UploadFile")

            with tempfile.NamedTemporaryFile(delete=False) as temp_file:
                temp_file.write(content)
                temp_path = temp_file.name

            try:
                upload_file(temp_path, object_name)
                log.info(f"Workspace file uploaded to MinIO: {object_name}")
                return object_name
            finally:
                if os.path.exists(temp_path):
                    os.remove(temp_path)

        except Exception as e:
            log.error(f"Failed to save workspace file to MinIO: {e}")
            raise IOError(f"Failed to save workspace file: {e}")

# Singleton instance
file_handler = FileHandler()
