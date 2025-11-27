import requests
import base64

def access_sharepoint(credentials: dict):
    access_token = credentials.get("access_token")

    if not access_token:
        return {
            "status": "error",
            "success": False,
            "message": "No access token provided."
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
            "sites": data.get("value", [])
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Failed to access SharePoint.",
            "details": str(e)
        }

def search_sharepoint(access_token: str, query: str):
    url = "https://graph.microsoft.com/v1.0/search/query"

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
            "results": results
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Search failed.",
            "details": str(e)
        }
    
def get_sharepoint_document(access_token: str, drive_id: str, file_id: str):
    import re

    download_url = f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{file_id}/content"
    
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
            "content_base64": file_base64
        }

    except requests.exceptions.RequestException as e:
        return {
            "status": "error",
            "success": False,
            "message": "Failed to download SharePoint document.",
            "details": str(e)
        }
    