# ai/src/agents/recruiter/services/file_handler.py
import os
from pathlib import Path
from typing import Literal
from datetime import datetime
from ai.src.agents.recruiter.utils.logger import log
from ai.src.agents.recruiter.config.settings import settings


class FileHandler:
    """Handle file operations for CV and JD documents."""

    # Base directory for storing files
    BASE_DIR = settings.BASE_DIR
    CV_DIR = settings.CV_DIR
    JD_DIR = settings.JD_DIR

    def __init__(self):
        """Initialize file handler and ensure directories exist."""
        self._ensure_directories()

    def _ensure_directories(self):
        """Create storage directories if they don't exist."""
        self.CV_DIR.mkdir(parents=True, exist_ok=True)
        self.JD_DIR.mkdir(parents=True, exist_ok=True)
        log.info(f"Storage directories initialized: {self.BASE_DIR}")

    def save_uploaded_file(self, file, file_type: Literal["jd", "cv"]) -> str:
        """
        Save uploaded file to local filesystem.

        Args:
            file: File object (from FastAPI UploadFile or similar)
            file_type: Type of file - either "jd" or "cv"

        Returns:
            str: File path where the file was saved

        Raises:
            ValueError: If file_type is invalid
            IOError: If file save fails
        """
        if file_type not in ["jd", "cv"]:
            raise ValueError(f"Invalid file_type: {file_type}. Must be 'jd' or 'cv'")

        # Determine target directory
        target_dir = self.JD_DIR if file_type == "jd" else self.CV_DIR

        # Generate unique filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        original_filename = getattr(file, 'filename', 'unknown')
        file_extension = Path(original_filename).suffix
        unique_filename = f"{timestamp}_{original_filename}"

        file_path = target_dir / unique_filename

        try:
            # Read file content
            content = file.read() if hasattr(file, 'read') else file

            # Write to disk
            with open(file_path, 'wb') as f:
                f.write(content)

            log.info(f"File saved successfully: {file_path}")
            return str(file_path)

        except Exception as e:
            log.error(f"Failed to save file: {e}")
            raise IOError(f"Failed to save file: {e}")

    @staticmethod
    def load_file(file_path: str) -> bytes:
        """
        Load file from filesystem.

        Args:
            file_path: Path to the file

        Returns:
            bytes: File content

        Raises:
            FileNotFoundError: If file doesn't exist
            IOError: If file read fails
        """
        path = Path(file_path)

        if not path.exists():
            log.error(f"File not found: {file_path}")
            raise FileNotFoundError(f"File not found: {file_path}")

        try:
            with open(path, 'rb') as f:
                content = f.read()

            log.info(f"File loaded successfully: {file_path}")
            return content

        except Exception as e:
            log.error(f"Failed to load file: {e}")
            raise IOError(f"Failed to load file: {e}")

    @staticmethod
    def delete_file(file_path: str) -> bool:
        """
        Delete file from filesystem.

        Args:
            file_path: Path to the file

        Returns:
            bool: True if deleted successfully, False otherwise
        """
        path = Path(file_path)

        if not path.exists():
            log.warning(f"File not found for deletion: {file_path}")
            return False

        try:
            path.unlink()
            log.info(f"File deleted successfully: {file_path}")
            return True

        except Exception as e:
            log.error(f"Failed to delete file: {e}")
            return False


# Singleton instance
file_handler = FileHandler()