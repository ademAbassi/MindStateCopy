# ai/src/agents/finance_agent2/api/schemas/rag_admin_schema.py
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime


class DocInfo(BaseModel):
    """Information about a stored PDF document."""
    filename: str
    size_kb: float


class DeleteResponse(BaseModel):
    """Response after deleting a document."""
    status: str
    deleted_vectors: int


class IngestResponse(BaseModel):
    """Response from document ingestion."""
    success: bool
    document_id: str
    filename: str
    message: str


class DocumentInfo(BaseModel):
    """Detailed information about a single document."""
    id: str
    filename: str
    file_type: str
    ingested_at: datetime
    chunk_count: int
    metadata: Optional[Dict[str, Any]] = None


class DocumentListResponse(BaseModel):
    """Paginated list of documents."""
    documents: List[DocumentInfo]
    total: int
    limit: int
    offset: int


class SearchResult(BaseModel):
    """Single search result."""
    document_id: str
    chunk_id: str
    content: str
    score: float
    metadata: Optional[Dict[str, Any]] = None


class SearchRequest(BaseModel):
    """Search request parameters."""
    query: str
    top_k: int = 5
    filter_metadata: Optional[Dict[str, Any]] = None


class SearchResponse(BaseModel):
    """Search results response."""
    query: str
    results: List[SearchResult]
    total: int
