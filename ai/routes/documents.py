from fastapi import APIRouter, UploadFile, Form, HTTPException, BackgroundTasks
import tempfile, os
from app.utils.text_extraction import extract_text
from app.utils.embeddings import embed_text
from app.qdrant_client import upsert_text
import requests

router = APIRouter(prefix="/documents", tags=["Documents"])

@router.post("/upload")
async def upload_document(client_id: str = Form(...), file: UploadFile = None):
    if not file:
        raise HTTPException(status_code=400, detail="No file provided")
    suffix = os.path.splitext(file.filename)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name
    try:
        text = extract_text(tmp_path)
    except Exception as e:
        os.remove(tmp_path)
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")
    os.remove(tmp_path)
    chunks = [c for c in text.split("\n\n") if len(c.strip())>50]
    if not chunks:
        chunks = [text]
    indexed = 0
    for i, chunk in enumerate(chunks):
        emb = embed_text(chunk)
        upsert_text(client_id, chunk, emb, metadata={"source": file.filename, "chunk_id": i})
        indexed += 1
    return {"message": f"{indexed} chunks indexed for {file.filename}"}

@router.post("/supabase_webhook")
async def supabase_webhook(payload: dict, background: BackgroundTasks):
    record = payload.get("record") or payload
    bucket = record.get("bucket")
    key = record.get("Key") or record.get("name") or record.get("path")
    client_id = record.get("client_id") or record.get("metadata", {}).get("client_id")
    if not client_id or not key:
        raise HTTPException(status_code=400, detail="missing client_id or key")
    background.add_task(process_and_index_from_supabase, client_id, bucket, key)
    return {"status":"accepted"}

def process_and_index_from_supabase(client_id: str, bucket: str, key: str):
    SUPABASE_URL = os.getenv("SUPABASE_URL")
    SUPABASE_KEY = os.getenv("SUPABASE_KEY")
    url = f"{SUPABASE_URL}/storage/v1/object/public/{bucket}/{key}"
    headers = {"Authorization": f"Bearer {SUPABASE_KEY}"} if SUPABASE_KEY else {}
    r = requests.get(url, headers=headers)
    if r.status_code != 200:
        return
    import tempfile, os
    suffix = os.path.splitext(key)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(r.content)
        tmp_path = tmp.name
    from app.utils.text_extraction import extract_text
    from app.utils.embeddings import embed_text
    from app.qdrant_client import upsert_text
    text = extract_text(tmp_path)
    os.remove(tmp_path)
    chunks = [c for c in text.split("\n\n") if len(c.strip())>50] or [text]
    for i,ch in enumerate(chunks):
        upsert_text(client_id, ch, embed_text(ch), metadata={"source": key, "chunk_id": i})
