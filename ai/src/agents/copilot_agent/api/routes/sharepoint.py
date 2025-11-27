from fastapi import APIRouter
from ai.src.agents.doc_insight.services.tools import access_sharepoint, search_sharepoint, get_sharepoint_document

router = APIRouter(prefix="/api/documents", tags=["Document Insight Agent"])

@router.post("/access_sharepoint")
def access_sharepoint_route(payload: dict):
    credentials = payload.get("credentials", {})
    result = access_sharepoint(credentials)
    result["credentials"] = credentials
    return result

@router.post("/search_sharepoint")  
def route_search_sharepoint(payload: dict):
    query = payload.get("query")
    credentials = payload.get("credentials", {})
    access_token = credentials.get("access_token")

    result = search_sharepoint(access_token, query)
    result["credentials"] = credentials
    return result

@router.post("/get_sharepoint_document")
def route_get_sharepoint_document(payload: dict):
    file_id = payload.get("file_id")
    drive_id = payload.get("drive_id")
    credentials = payload.get("credentials", {})
    access_token = credentials.get("access_token")

    result = get_sharepoint_document(access_token, drive_id, file_id)
    result["credentials"] = credentials

    return result
