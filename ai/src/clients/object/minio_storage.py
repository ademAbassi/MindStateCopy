import os

from minio import Minio, S3Error
from minio.credentials import StaticProvider
from typing import List, Optional

# --- Configuration from environment ---
MINIO_URL = os.getenv("MINIO_URL")  # Internal URL for K8s (e.g., minio.mindstate-preprod.svc.cluster.local:9000)
MINIO_EXTERNAL_URL = os.getenv("MINIO_EXTERNAL_URL")  # External URL for presigned URLs (e.g., https://s3.preprodmindstate.cloud)
MINIO_ACCESS_KEY = os.getenv("MINIO_ACCESS_KEY")
MINIO_SECRET_KEY = os.getenv("MINIO_SECRET_KEY")
MINIO_BUCKET = os.getenv("MINIO_BUCKET")
MINIO_SECURE = os.getenv("MINIO_SECURE", "false").lower() == "true"

# --- Initialize MinIO client ---
minio_client = Minio(
    endpoint=MINIO_URL,
    credentials=StaticProvider(MINIO_ACCESS_KEY, MINIO_SECRET_KEY),
    secure=MINIO_SECURE,
)

# --- Ensure bucket exists ---
def ensure_bucket_exists(bucket_name: str = MINIO_BUCKET):
    """Create the bucket if it doesn't exist."""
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
    If MINIO_EXTERNAL_URL is set, replaces the internal URL with the external one.
    """
    from datetime import timedelta
    
    # Generate presigned URL using internal endpoint
    presigned_url = minio_client.presigned_get_object(
        bucket_name=bucket_name,
        object_name=object_name,
        expires=timedelta(seconds=expires)
    )
    
    # Replace internal URL with external URL if configured
    if MINIO_EXTERNAL_URL and MINIO_URL:
        # Build the internal URL pattern (http or https based on MINIO_SECURE)
        protocol = "https" if MINIO_SECURE else "http"
        internal_url_prefix = f"{protocol}://{MINIO_URL}"
        
        # Replace with external URL
        if presigned_url.startswith(internal_url_prefix):
            presigned_url = presigned_url.replace(internal_url_prefix, MINIO_EXTERNAL_URL, 1)
    
    return presigned_url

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