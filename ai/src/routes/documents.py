from fastapi import APIRouter, UploadFile, Form, HTTPException
import tempfile, os

# Import utilities
from ai.src.utils.text_extraction import extract_text
from ai.src.utils.embeddings import embed_text
from ai.src.clients.vector.qdrant_storage import upsert_text
from ai.src.clients.object.minio_storage import upload_file

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post("/upload")
async def upload_document(client_id: str = Form(...), file: UploadFile = None):
    """
    Upload a document:
    - Store file in MinIO
    """
    if not file:
        raise HTTPException(status_code=400, detail="No file provided")

    suffix = os.path.splitext(file.filename)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name

    try:
        object_name = f"{client_id}/{file.filename}"
        minio_url = upload_file(tmp_path, object_name=object_name)

    except Exception as e:
        os.remove(tmp_path)
        raise HTTPException(status_code=500, detail=f"Upload or extraction failed: {e}")

    finally:
        # Clean up local temp file
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

    return {
        "message": f"{file.filename} uploaded",
        "file_url": minio_url,
        "client_id": client_id,
    }


@router.post("/upload-embed")
async def upload_document(client_id: str = Form(...), file: UploadFile = None):
    """
    Upload a document:
    - Store file in MinIO
    - Extract text and chunk it
    - Embed chunks and upsert to Qdrant
    """
    if not file:
        raise HTTPException(status_code=400, detail="No file provided")

    suffix = os.path.splitext(file.filename)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name

    try:
        # 1️⃣ Upload file to MinIO first
        object_name = f"{client_id}/{file.filename}"
        minio_url = upload_file(tmp_path, object_name=object_name)

        # 2️⃣ Extract text from the file
        text = extract_text(tmp_path)

    except Exception as e:
        os.remove(tmp_path)
        raise HTTPException(status_code=500, detail=f"Upload or extraction failed: {e}")

    finally:
        # Clean up local temp file
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

    # 3️⃣ Split text into meaningful chunks
    chunks = [c for c in text.split("\n\n") if len(c.strip()) > 50]
    if not chunks:
        chunks = [text]

    # 4️⃣ Embed and upsert each chunk into Qdrant
    indexed = 0
    for i, chunk in enumerate(chunks):
        emb = embed_text(chunk)
        upsert_text(
            client_id,
            chunk,
            emb,
            metadata={
                "source": file.filename,
                "chunk_id": i,
                "minio_url": minio_url,
            },
        )
        indexed += 1

    return {
        "message": f"{indexed} chunks indexed for {file.filename}",
        "file_url": minio_url,
        "client_id": client_id,
    }
