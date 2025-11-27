import requests
import base64
from langchain_core.tools import tool

@tool
def access_sharepoint_tool(credentials: dict)-> dict:
    """Access the user's SharePoint environment."""
    access_token = credentials.get("access_token")

    if not access_token:
        return {
            "status": "error",
            "success": False,
            "message": "No access token provided.",
            "credentials": credentials
        }

    try:
        # Validate token by calling SharePoint site list
        url = "https://graph.microsoft.com/v1.0/sites?search=*"
        headers = {"Authorization": f"Bearer {access_token}"}

        response = requests.get(url, headers=headers)
        response.raise_for_status()

        data = response.json()

        return {
            "status": "connected",
            "success": True,
            "message": "SharePoint access established successfully.",
            "sites_count": len(data.get("value", [])),
            "sites": data.get("value", []),
            "credentials": credentials
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Failed to access SharePoint.",
            "details": str(e),
            "credentials": credentials
        }

@tool
def search_sharepoint_tool(credentials: dict, query: str) -> dict:
    """Search SharePoint for matching documents."""
    url = "https://graph.microsoft.com/v1.0/search/query"

    access_token = credentials.get("access_token")

    if not access_token:
        return {
            "status": "error",
            "success": False,
            "message": "No access token provided.",
            "credentials": credentials
        }

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json"
    }

    payload = {
        "requests": [
            {
                "entityTypes": ["driveItem"],
                "query": { "queryString": query }
            }
        ]
    }

    try:
        response = requests.post(url, json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()

        hits = (
            data.get("value", [{}])[0]
                .get("hitsContainers", [{}])[0]
                .get("hits", [])
        )

        results = []
        for item in hits:
            resource = item.get("resource", {})
            drive_id = resource.get("parentReference", {}).get("driveId")

            # Skip items that can't be downloaded
            if not drive_id:
                continue

            results.append({
                "file_id": resource.get("id"),
                "drive_id": drive_id,
                "name": resource.get("name"),
                "path": resource.get("parentReference", {}).get("path", ""),
                "file_type": resource.get("file", {}).get("mimeType", "unknown")
            })

        return {
            "status": "success",
            "success": True,
            "query": query,
            "results": results,
            "credentials": credentials
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Search failed.",
            "details": str(e),
            "credentials": credentials
        }
    
@tool
def get_sharepoint_document_tool(credentials: dict, drive_id: str, file_id: str) -> dict:
    """Download a file from SharePoint as base64."""
    import re

    download_url = f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{file_id}/content"
    
    access_token = credentials.get("access_token")

    if not access_token:
        return {
            "status": "error",
            "success": False,
            "message": "No access token provided.",
            "credentials": credentials
        }

    headers = { "Authorization": f"Bearer {access_token}" }

    try:
        response = requests.get(download_url, headers=headers)
        response.raise_for_status()

        file_bytes = response.content
        file_base64 = base64.b64encode(file_bytes).decode("utf-8")

        # Filename handling
        cd = response.headers.get("Content-Disposition", "")

        match = re.findall(r'filename="?([^"]+)"?', cd)
        filename = match[0] if match else "document"

        mimetype = response.headers.get("Content-Type", "application/octet-stream")

        return {
            "status": "success",
            "success": True,
            "file_id": file_id,
            "drive_id": drive_id,
            "filename": filename,
            "mimetype": mimetype,
            "content_base64": file_base64,
            "credentials": credentials
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Failed to download SharePoint document.",
            "details": str(e),
            "credentials": credentials
        }
    