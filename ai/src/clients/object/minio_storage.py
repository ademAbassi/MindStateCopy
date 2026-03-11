import os

from minio import Minio, S3Error
from minio.credentials import StaticProvider
from typing import List, Optional

# --- Configuration from environment ---
MINIO_URL = os.getenv("MINIO_URL")                          # external URL (for presigned URLs)
MINIO_INTERNAL_URL = os.getenv("MINIO_INTERNAL_URL", "")     # internal k8s URL (for S3 operations)
MINIO_ACCESS_KEY = os.getenv("MINIO_ACCESS_KEY")
MINIO_SECRET_KEY = os.getenv("MINIO_SECRET_KEY")
MINIO_BUCKET = os.getenv("MINIO_BUCKET")
MINIO_SECURE = os.getenv("MINIO_SECURE", "false").lower() == "true"
MINIO_INTERNAL_SECURE = os.getenv("MINIO_INTERNAL_SECURE", "false").lower() == "true"

# --- Internal client: actual S3 operations (upload/download/delete) ---
# Uses internal k8s DNS to avoid reverse proxy signature issues
_internal_endpoint = MINIO_INTERNAL_URL if MINIO_INTERNAL_URL else MINIO_URL
_internal_secure = MINIO_INTERNAL_SECURE if MINIO_INTERNAL_URL else MINIO_SECURE

minio_client = Minio(
    endpoint=_internal_endpoint,
    credentials=StaticProvider(MINIO_ACCESS_KEY, MINIO_SECRET_KEY),
    secure=_internal_secure,
)

# --- External client: presigned URLs only (browser-facing) ---
minio_external_client = Minio(
    endpoint=MINIO_URL,
    credentials=StaticProvider(MINIO_ACCESS_KEY, MINIO_SECRET_KEY),
    secure=MINIO_SECURE,
)

# --- Ensure bucket exists ---
def ensure_bucket_exists(bucket_name: str = MINIO_BUCKET):
    """Create the bucket if it doesn’t exist."""
    if not minio_client.bucket_exists(bucket_name=bucket_name):
        minio_client.make_bucket(bucket_name=bucket_name)


# --- Upload file ---
def upload_file(file_path: str, object_name: str = None, bucket_name: str = MINIO_BUCKET) -> str:
    """
    Upload a file to MinIO and return its public URL.
    """
    ensure_bucket_exists(bucket_name)
    object_name = object_name or os.path.basename(file_path)
    minio_client.fput_object(
        bucket_name=bucket_name,
        object_name=object_name,
        file_path=file_path)
    url = f"{MINIO_URL}/{bucket_name}/{object_name}"
    return url


# --- Download file ---
def download_file(object_name: str, destination_path: str, bucket_name: str = MINIO_BUCKET):
    """
    Download a file from MinIO.
    """
    minio_client.fget_object(
        bucket_name=bucket_name,
        object_name=object_name,
        file_path=destination_path)


# --- Delete file ---
def delete_file(object_name: str, bucket_name: str = MINIO_BUCKET):
    """
    Delete a file from MinIO.
    """
    try:
        minio_client.remove_object(bucket_name, object_name)
    except S3Error as e:
        print(f"Error deleting {object_name}: {e}")


# --- Generate presigned URL (optional) ---
def get_presigned_url(object_name: str, expires=3600, bucket_name: str = MINIO_BUCKET) -> str:
    """
    Get a temporary presigned URL for accessing an object.
    Uses external client so URLs are accessible from browser.
    """
    from datetime import timedelta
    return minio_external_client.presigned_get_object(
        bucket_name=bucket_name,
        object_name=object_name,
        expires=timedelta(seconds=expires)
    )

def object_exists(object_name: str, bucket_name: str = MINIO_BUCKET) -> bool:
    """
    Vérifie si un objet existe dans MinIO.
    Retourne True/False.
    """
    try:
        minio_client.stat_object(bucket_name, object_name)
        return True
    except S3Error as e:
        if e.code in ("NoSuchKey", "NotFound", "NoSuchObject"):
            return False
        raise

def list_objects(prefix: str, bucket_name: str = MINIO_BUCKET) -> List[str]:
    """
    Liste tous les objets sous un prefix donné.
    Ex: prefix="Fiscal & Accounting/achats/"
    """
    ensure_bucket_exists(bucket_name)
    objects: List[str] = []
    try:
        for obj in minio_client.list_objects(
            bucket_name=bucket_name,
            prefix=prefix,
            recursive=True
        ):
            objects.append(obj.object_name)
    except S3Error:
        raise

    return objects